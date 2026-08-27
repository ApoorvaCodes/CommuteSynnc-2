FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install global dependencies for Expo
RUN npm install -g expo-cli @expo/ngrok

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy project files
COPY . .

# Expose Metro Bundler port
EXPOSE 8081

# Start the Expo development server in tunnel mode by default 
# so it can be accessed from a mobile dev device outside the Docker network.
CMD ["npx", "expo", "start", "--tunnel"]
