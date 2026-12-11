FROM node:20-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
RUN npm ci --workspace=shared --workspace=server

COPY tsconfig.base.json ./
COPY shared ./shared
COPY server ./server

RUN npm run build -w shared && npm run build -w server

ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "server/dist/index.js"]
