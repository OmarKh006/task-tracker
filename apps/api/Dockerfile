FROM node:24-slim
# openssl for Prisma, fonts for the text in report graphs
RUN apt-get update && apt-get install -y openssl fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
