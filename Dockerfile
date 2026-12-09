FROM node:24-bookworm-slim

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV RELIEFFLOW_ENV_FILE=/app/data/wallets.env
EXPOSE 3000
CMD ["node", "docker/start.mjs"]
