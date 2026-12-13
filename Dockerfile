# Single container: builds the web app and the API, then serves both on one port.
FROM node:22-bookworm-slim
WORKDIR /app
RUN npm install -g pnpm@10
COPY . .
RUN pnpm install --no-frozen-lockfile
RUN pnpm --filter @workspace/tim-terminology-assurance run build \
 && pnpm --filter @workspace/api-server run build
ENV NODE_ENV=production \
    STATIC_DIR=/app/artifacts/tim-terminology-assurance/dist/public
EXPOSE 10000
# Create/update database tables, then start the server.
CMD ["sh", "-c", "pnpm --filter @workspace/db run push --force && PORT=${PORT:-10000} node --enable-source-maps artifacts/api-server/dist/index.mjs"]
