FROM node:24-alpine
RUN addgroup -g 10002 -S pspgroup && adduser -u 10002 -S pspuser -G pspgroup
WORKDIR /app
COPY --chown=10002:10002 server.js ./
USER 10002:10002
EXPOSE 8090
CMD ["node", "server.js"]
