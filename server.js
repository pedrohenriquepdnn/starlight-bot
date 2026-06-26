import express from 'express';
import cors from 'cors';
import { chromium } from 'playwright';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Armazenar dados extraídos (em produção use um banco de dados)
let dadosExtraidos = [];

// FUNÇÃO REUTILIZÁVEL: Login e navegação inicial
async function fazerLoginENavegar(page, urlDestino = null) {
  try {
    await page.goto('https://jogofamous.com/index.php', {
      timeout: 60000,
      waitUntil: 'domcontentloaded'
    });
    
    // Usando credenciais do .env
    const email = process.env.EMAIL || 'chasehawke575@gmail.com';
    const senha = process.env.SENHA || 'tyler@8017';
    
    const allInputs = await page.locator('input').all();
    
    if (allInputs.length < 9) {
      throw new Error('Formulário de login não encontrado');
    }
    
    await allInputs[6].fill(email);
    await allInputs[7].fill(senha);
    
    await Promise.all([
      page.waitForNavigation({ timeout: 60000 }),
      allInputs[8].click()
    ]);
    
    console.log("Logado com sucesso!");
    
    if (urlDestino) {
      await page.goto(urlDestino, {
        timeout: 60000,
        waitUntil: 'networkidle'
      });
      console.log(`Navegou para: ${urlDestino}`);
    }
    
    return true;
  } catch (error) {
    console.error('Erro no login:', error);
    throw error;
  }
}

// ROTA: Extrair dados
app.post('/api/extract', async (req, res) => {
  const { url } = req.body;
  
  if (!url) {
    return res.status(400).json({ 
      error: 'URL é obrigatória. Exemplo: /api/extract com body {"url": "https://jogofamous.com/"}'
    });
  }
  
  let browser = null;
  
  try {
    console.log('Iniciando extração de dados...');
    
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--disable-gpu'
      ]
    });
    
    const context = await browser.newContext();
    const page = await context.newPage();
    
    // Fazer login
    await fazerLoginENavegar(page, url);
    
    // Extrair dados da página atual
    const dados = await page.evaluate(() => {
      // Ajuste este seletor conforme sua necessidade
      const tabela = document.querySelector('table');
      if (!tabela) return [];
      
      const linhas = tabela.querySelectorAll('tr');
      const dadosExtraidos = [];
      
      linhas.forEach(linha => {
        const colunas = linha.querySelectorAll('td');
        if (colunas.length > 0) {
          const linhaDados = [];
          colunas.forEach(col => {
            linhaDados.push(col.textContent.trim());
          });
          dadosExtraidos.push(linhaDados);
        }
      });
      
      return dadosExtraidos;
    });
    
    // Armazenar dados
    dadosExtraidos = dados;
    console.log(`Dados extraídos: ${dados.length} linhas`);
    
    await browser.close();
    
    res.json({
      success: true,
      dados: dados,
      total: dados.length
    });
    
  } catch (error) {
    console.error('Erro:', error);
    if (browser) await browser.close();
    
    res.status(500).json({
      success: false,
      error: error.message,
      detalhes: 'Erro ao extrair dados. Verifique a URL e tente novamente.'
    });
  }
});

// ROTA: Buscar dados extraídos
app.get('/api/dados', (req, res) => {
  res.json({
    dados: dadosExtraidos,
    total: dadosExtraidos.length,
    ultimaAtualizacao: new Date().toISOString()
  });
});

// ROTA: Limpar dados
app.delete('/api/dados', (req, res) => {
  dadosExtraidos = [];
  res.json({ success: true, message: 'Dados limpos com sucesso!' });
});

// ROTA: Status
app.get('/api/status', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    dadosArmazenados: dadosExtraidos.length
  });
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});