import { BadRequestException, Controller, Injectable, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

/** Minimal Telegram Bot API client. Errors never include the token. */
@Injectable()
export class TelegramService {
  get configured() {
    return !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
  }

  async send(text: string) {
    return String(
      (await this.call('sendMessage', this.body({ text: text.slice(0, 4096) }))).message_id,
    );
  }

  async edit(messageId: string, text: string) {
    try {
      await this.call(
        'editMessageText',
        this.body({ message_id: messageId, text: text.slice(0, 4096) }),
      );
    } catch (error) {
      // Nothing to do if the text is unchanged or the user deleted the message.
      if (!/not modified|not found/i.test(String(error))) throw error;
    }
  }

  async photo(png: Buffer, caption: string) {
    const form = this.body({ caption });
    form.append('photo', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'graph.png');
    return String((await this.call('sendPhoto', form)).message_id);
  }

  private body(fields: Record<string, string>) {
    const form = new FormData();
    form.append('chat_id', process.env.TELEGRAM_CHAT_ID!);
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    return form;
  }

  private async call(method: string, body: FormData) {
    const res = await fetch(
      `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`,
      {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(15_000),
      },
    );
    const data = (await res.json()) as {
      ok: boolean;
      description?: string;
      result: { message_id: number };
    };
    if (!data.ok) throw new Error(`Telegram ${method}: ${data.description}`);
    return data.result;
  }
}

@ApiTags('telegram')
@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegram: TelegramService) {}

  @Post('test')
  async test() {
    if (!this.telegram.configured) throw new BadRequestException('Set the Telegram values in .env');
    try {
      await this.telegram.send(`${process.env.APP_NAME}: Telegram is connected ✅`);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
    return { sent: true };
  }
}
