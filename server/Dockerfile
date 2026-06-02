FROM node:20-alpine

WORKDIR /app

# Copy package and package-lock to leverage Docker build cache
COPY package*.json ./

# Install only production dependencies
RUN npm ci --only=production

# Copy the server source code
COPY . .

# Set default environment variables (can be overridden in docker-compose or .env)
ENV PORT=8080
ENV API_TOKEN=""
ENV MEDIA_DIR=/app/media

EXPOSE 8080

CMD ["node", "server.js"]