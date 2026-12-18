FROM node:24-bookworm-slim
WORKDIR /app
COPY server.mjs ./
COPY web ./web
COPY licenses ./licenses
ENV NODE_ENV=production RDR_HOSTED=1 RDR_DROP_ROOT=1 RDR_DATA_DIR=/data PORT=8080
EXPOSE 8080
CMD ["node","server.mjs"]
