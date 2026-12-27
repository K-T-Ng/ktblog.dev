FROM node:26-slim AS build
# Node 25+ images ship without corepack. Keep the version equal to the one in compose.dev.yaml.
RUN npm install -g corepack@0.37.0 && corepack enable
WORKDIR /workspace
COPY apps/web/package.json apps/web/pnpm-lock.yaml apps/web/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps/web ./
RUN pnpm build

FROM node:26-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /workspace ./
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--hostname", "0.0.0.0"]
