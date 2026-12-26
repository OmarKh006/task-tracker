# Run from the project folder. Starts a temporary copy with an empty database, tests it, then removes it.
param([switch]$Telegram)  # -Telegram also sends one real message from your running app
$ErrorActionPreference = 'Stop'
$base = 'http://localhost:3100'
$compose = @('compose', '-p', 'tracker-test', '-f', 'docker-compose.yml', '-f', 'docker-compose.test.yml')
$script:passed = 0; $script:failed = 0
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession

function Get-EnvValue($key) {
    $line = Get-Content .env | Where-Object { $_ -match "^$key=" } | Select-Object -First 1
    if (-not $line) { throw "$key is missing from .env" }
    return $line.Substring($key.Length + 1).Trim().Trim("'", '"')
}
function Report($name, $ok) {
    if ($ok) { $script:passed++; Write-Host "  PASS  $name" -ForegroundColor Green }
    else { $script:failed++; Write-Host "  FAIL  $name" -ForegroundColor Red }
}
function Call($method, $path, $body = $null) {
    $req = @{ Method = $method; Uri = "$base/api/v1$path"; WebSession = $session; UseBasicParsing = $true }
    if ($null -ne $body) { $req.ContentType = 'application/json'; $req.Body = ($body | ConvertTo-Json) }
    $status = 0; $json = $null
    try {
        $res = Invoke-WebRequest @req
        $status = [int]$res.StatusCode
        try { $json = $res.Content | ConvertFrom-Json } catch { }
    } catch {
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
    }
    return [pscustomobject]@{ Status = $status; Json = $json }
}
function Expect($name, $res, $status) { Report "$name (expected $status, got $($res.Status))" ($res.Status -eq $status) }

function Get-Iso($date) { $date.ToString('yyyy-MM-dd', [cultureinfo]::InvariantCulture) }
function Get-Sunday($date) { Get-Iso $date.AddDays(-[int]$date.DayOfWeek) }
function Get-Day($date) { (Call GET "/weeks/$(Get-Sunday $date)").Json.days | Where-Object { $_.date -eq (Get-Iso $date) } }
function Add-Task($date, $title) { (Call POST "/weeks/$(Get-Sunday $date)/tasks" @{ title = $title }).Json.id }
function Set-Slot($id, $date, $slot) { Call PATCH "/tasks/$id" @{ day = (Get-Iso $date); slot = $slot } }
function Add-Challenge($title) { (Call POST "/weeks/$week/challenges" @{ title = $title }).Json.id }
function Get-EntryId($date, $challengeId) { ((Get-Day $date).challenges | Where-Object { $_.challengeId -eq $challengeId }).entryId }

$user = Get-EnvValue 'APP_USERNAME'
$password = Get-EnvValue 'APP_PASSWORD'
$today = (Get-Date).Date
$tomorrow = $today.AddDays(1)
$later = $today.AddDays(2)
$week = Get-Sunday $today
$daysLeft = 7 - [int]$today.DayOfWeek

try {
    Write-Host 'Starting the temporary test copy...' -ForegroundColor Cyan
    & docker @compose down -v
    & docker @compose up -d --build
    if ($LASTEXITCODE -ne 0) { throw 'Docker could not start the test copy' }
    $ready = $false
    foreach ($i in 1..60) {
        if ((Call GET '/auth/me').Status -eq 401) { $ready = $true; break }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) { & docker @compose logs api --tail 30; throw 'The API did not become ready' }

    Write-Host "`n== Login ==" -ForegroundColor Cyan
    Report 'Protected route rejects a visitor' ((Call GET '/weeks/current').Status -eq 401)
    Expect 'Wrong password' (Call POST '/auth/login' @{ username = $user; password = "$password-wrong" }) 401
    Expect 'Correct login' (Call POST '/auth/login' @{ username = $user; password = $password }) 204
    Expect 'Session works' (Call GET '/auth/me') 200
    Expect 'Swagger definition' ([pscustomobject]@{ Status = [int](Invoke-WebRequest "$base/api/docs-json" -WebSession $session -UseBasicParsing).StatusCode }) 200

    Write-Host "`n== Weeks and planning ==" -ForegroundColor Cyan
    $r = Call GET '/weeks/current'
    Report 'Current week starts on Sunday' ($r.Json.startDate -eq $week)
    Expect 'A week must start on a Sunday' (Call GET "/weeks/$(Get-Iso ([datetime]$week).AddDays(1))") 400
    Expect 'Past week cannot be planned' (Call POST "/weeks/$(Get-Iso ([datetime]$week).AddDays(-7))/tasks" @{ title = 'Old' }) 400
    Expect 'Empty title' (Call POST "/weeks/$week/tasks" @{ title = '   ' }) 400

    $big = Add-Task $today 'Big task'
    Expect 'Assign before confirming' (Set-Slot $big $today 'BIG') 409
    Expect 'Confirm drafts' (Call POST "/weeks/$week/confirm") 200
    Expect 'Assign before choosing a method' (Set-Slot $big $today 'BIG') 409
    Expect 'Choose 1-3-5' (Call PUT "/days/$(Get-Iso $today)/method" @{ method = 'ONE_THREE_FIVE' }) 200
    Expect 'Assign the big task' (Set-Slot $big $today 'BIG') 200
    Expect 'Second big task is refused' (Set-Slot (Add-Task $today 'Big 2') $today 'BIG') 409
    Expect 'TOP slot is refused on a 1-3-5 day' (Set-Slot (Add-Task $today 'Top') $today 'TOP') 400
    Expect 'Bonus 1' (Set-Slot (Add-Task $today 'Bonus 1') $today 'BONUS') 200
    Expect 'Bonus 2' (Set-Slot (Add-Task $today 'Bonus 2') $today 'BONUS') 200
    Expect 'Bonus 3 is refused' (Set-Slot (Add-Task $today 'Bonus 3') $today 'BONUS') 409
    Expect 'Method cannot change under assigned tasks' (Call PUT "/days/$(Get-Iso $today)/method" @{ method = 'TOP_THREE' }) 409

    Write-Host "`n== Finishing tasks ==" -ForegroundColor Cyan
    Expect 'Finish today''s task' (Call PUT "/tasks/$big/completion") 200
    $day = Get-Day $today
    Report 'Score is 100% and ignores bonus tasks' ($day.score.percent -eq 100 -and $day.score.planned -eq 1)
    Expect 'Finished task cannot be deleted' (Call DELETE "/tasks/$big") 409
    Expect 'Untick' (Call DELETE "/tasks/$big/completion") 200
    Report 'Score returns to 0%' ((Get-Day $today).score.percent -eq 0)

    foreach ($d in @($tomorrow, $later)) {
        $null = Add-Task $d 'Seed'
        $null = Call POST "/weeks/$(Get-Sunday $d)/confirm"
        $null = Call PUT "/days/$(Get-Iso $d)/method" @{ method = 'TOP_THREE' }
    }
    $ahead1 = Add-Task $tomorrow 'Tomorrow 1'; $null = Set-Slot $ahead1 $tomorrow 'TOP'
    $ahead2 = Add-Task $tomorrow 'Tomorrow 2'; $null = Set-Slot $ahead2 $tomorrow 'TOP'
    $far = Add-Task $later 'Later'; $null = Set-Slot $far $later 'TOP'
    Expect 'Finish 1 task from tomorrow' (Call PUT "/tasks/$ahead1/completion") 200
    Expect 'A second one is refused' (Call PUT "/tasks/$ahead2/completion") 409
    Expect 'The day after tomorrow is refused' (Call PUT "/tasks/$far/completion") 400
    Report 'Task is marked as done early' (((Get-Day $tomorrow).tasks | Where-Object { $_.id -eq $ahead1 }).status -eq 'early')
    Expect 'Delete an unfinished future task' (Call DELETE "/tasks/$far") 204

    Write-Host "`n== Challenges ==" -ForegroundColor Cyan
    $read = Add-Challenge 'Read 10 pages'
    $entry = Get-EntryId $today $read
    Expect 'Tick today' (Call PUT "/challenge-entries/$entry/completion") 200
    Expect 'Ticked challenge cannot be deleted' (Call DELETE "/challenges/$read") 409
    if ($daysLeft -gt 1) {
        Expect 'Tomorrow is not open yet' (Call PUT "/challenge-entries/$(Get-EntryId $tomorrow $read)/completion") 409
        $r = Call POST "/challenges/$read/stop"
        Expect 'Stop a challenge' $r 200
        Report 'Only the remaining days are removed' ($r.Json.removedDays -eq ($daysLeft - 1))
        Report 'Today''s tick is kept' ($null -ne (Get-EntryId $today $read))
    } else {
        Expect 'Nothing left to stop on Saturday' (Call POST "/challenges/$read/stop") 409
    }
    $temp = Add-Challenge 'Added by mistake'
    Expect 'Delete a challenge with no history' (Call DELETE "/challenges/$temp") 204

    Write-Host "`n== Reports (stage 3) ==" -ForegroundColor Cyan
    Expect 'Telegram is switched off in the test copy' (Call POST '/telegram/test') 400
    & docker @compose exec -T api npm test
    Report 'Unit tests (rules and report messages)' ($LASTEXITCODE -eq 0)
    $graph = "const {chartSvg}=require('./dist/reports/format');const {Resvg}=require('@resvg/resvg-js');const png=new Resvg(chartSvg('t',[{label:'Sun',percent:50}]),{font:{loadSystemFonts:true}}).render().asPng();process.exit(png.length>1000?0:1)"
    & docker @compose exec -T api node -e $graph
    Report 'Graph image can be created' ($LASTEXITCODE -eq 0)

    Write-Host "`n== Screens and graphs (stage 4) ==" -ForegroundColor Cyan
    $r = Call GET "/stats?from=$week&to=$(Get-Iso ([datetime]$week).AddDays(6))&group=day"
    Report 'Weekly graph data has 7 days' (@($r.Json | ForEach-Object { $_ }).Count -eq 7)
    $year = $today.Year
    $r = Call GET "/stats?from=$year-01-01&to=$year-12-31&group=month"
    Report 'Yearly graph data has 12 months' (@($r.Json | ForEach-Object { $_ }).Count -eq 12)
    Expect 'Invalid graph date is refused' (Call GET '/stats?from=abc&to=def&group=day') 400
    foreach ($path in '/', '/stats', '/login') {
        $page = Invoke-WebRequest "$base$path" -WebSession $session -UseBasicParsing
        Report "Page $path loads" ($page.StatusCode -eq 200)
    }

    Write-Host "`n== Repository (stage 5) ==" -ForegroundColor Cyan
    foreach ($file in 'README.md', 'docs/architecture.md', '.github/workflows/ci.yml', 'apps/api/package-lock.json', 'apps/web/package-lock.json') {
        Report "$file exists" (Test-Path $file)
    }
    Report '.env is not tracked by Git' (-not (& git ls-files .env))
    Report '.env was never committed' (-not (& git log --all --oneline -- .env))

    Write-Host "`n== Code quality (polish phase 1) ==" -ForegroundColor Cyan
    foreach ($app in 'api', 'web') {
        & docker @compose exec -T $app npm run lint
        Report "$app lint" ($LASTEXITCODE -eq 0)
    }
    & docker @compose exec -T api npm run format:check
    Report 'api formatting' ($LASTEXITCODE -eq 0)

    Write-Host "`n== Integration tests (polish phase 2) ==" -ForegroundColor Cyan
    $int = @('compose', '-p', 'tracker-int', '-f', 'docker-compose.integration.yml')
    & docker @int run --build --rm tests
    Report 'Integration tests' ($LASTEXITCODE -eq 0)
    & docker @int down
} catch {
    Report "Script stopped: $($_.Exception.Message)" $false
} finally {
    Write-Host "`nRemoving the temporary test copy..." -ForegroundColor Cyan
    & docker @compose down -v
}

if ($Telegram) {
    Write-Host "`n== Real Telegram (running app on port 3000) ==" -ForegroundColor Cyan
    $base = 'http://localhost:3000'
    $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
    Expect 'Log in to the running app' (Call POST '/auth/login' @{ username = $user; password = $password }) 204
    Expect 'Telegram accepts a test message' (Call POST '/telegram/test') 201
}

$total = $script:passed + $script:failed
if ($script:failed) { Write-Host "$($script:failed) of $total CHECKS FAILED" -ForegroundColor Red; exit 1 }
Write-Host "ALL $total CHECKS PASSED" -ForegroundColor Green