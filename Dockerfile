FROM node:26-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.web.config.ts ./
COPY src/web ./src/web
COPY src/core ./src/core
RUN npm run build:web

FROM node:26-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src/server ./src/server
COPY src/core ./src/core
COPY scripts/hash-admin-password.ts ./scripts/hash-admin-password.ts
COPY --from=web /app/dist/web ./dist/web
RUN mkdir /data && chown node:node /data
USER node
CMD ["node", "src/server/main.ts"]
