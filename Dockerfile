# Usar imagem oficial do Playwright com Ubuntu
FROM mcr.microsoft.com/playwright:v1.40.0-focal

# Criar diretório da aplicação
WORKDIR /app

# Copiar package.json e package-lock.json primeiro (melhor para cache)
COPY package*.json ./

# Instalar dependências Node.js
RUN npm install

# Copiar o resto do código fonte
COPY . .

# Configurar variáveis de ambiente para o Playwright
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

# Expor a porta 3001 (a que você definiu no .env)
EXPOSE 3001

# Comando para iniciar a aplicação
CMD ["npm", "start"]