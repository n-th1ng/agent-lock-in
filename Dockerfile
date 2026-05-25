FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
COPY src/ ./src/
COPY db/ ./db/
COPY quiz/ ./quiz/
COPY notion/ ./notion/
RUN npm install --production
RUN addgroup -S lockin && adduser -S lockin -G lockin
USER lockin
EXPOSE 3005 3010
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD node -e "require('http').get('http://localhost:3005/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"
CMD ["node", "src/bot.js"]