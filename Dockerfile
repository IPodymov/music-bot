FROM node:22-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS build
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine AS production-dependencies
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci --omit=dev && npx prisma generate

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -S musicbot && adduser -S -G musicbot musicbot
COPY --from=production-dependencies --chown=musicbot:musicbot /app/node_modules ./node_modules
COPY --from=build --chown=musicbot:musicbot /app/dist ./dist
COPY --chown=musicbot:musicbot package.json ./package.json
COPY --chown=musicbot:musicbot prisma ./prisma
COPY --chown=musicbot:musicbot docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh
USER musicbot
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]
