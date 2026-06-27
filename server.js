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

// Armazenar dados extraídos
let dadosGravadora = {
  resumo: {
    trabalhosLancados: 0,
    vendasTotais: 0,
    streamsTotais: 0,
    totalArtistas: 0
  },
  catalogo: [],
  vendas: [],
  streams: [],
  lucrosTrabalhos: [],
  lucrosShows: [],
  ultimaAtualizacao: null,
  proximoPagamento: null
};

// FUNÇÃO REUTILIZÁVEL: Login e navegação inicial (ORIGINAL)
async function fazerLoginENavegar(page, urlDestino = null) {
  // Ir para página de login
  await page.goto('https://jogofamous.com/index.php', {
    timeout: 60000,
    waitUntil: 'domcontentloaded'
  });
  
  // Usar credenciais do .env
  const email = process.env.EMAIL
  const senha = process.env.SENHA
  
  const allInputs = await page.locator('input').all();
  
  await allInputs[6].fill(email);
  await allInputs[7].fill(senha);
  
  await Promise.all([
    page.waitForNavigation({ timeout: 60000 }),
    allInputs[8].click()
  ]);
  
  console.log("✅ Logado com sucesso!");
  
  // Se tiver URL de destino, navega para ela
  if (urlDestino) {
    await page.goto(urlDestino, {
      timeout: 60000,
      waitUntil: 'networkidle'
    });
    console.log(`📍 Navegou para: ${urlDestino}`);
  }
}

// FUNÇÃO: Extrair dados da gravadora
async function extrairDadosGravadora(page) {
  console.log('📊 Extraindo dados...');
  
  // Aguardar os cards carregarem
  await page.waitForSelector('.widget-rounded-circle', { timeout: 30000 });
  await page.waitForTimeout(2000);
  
  return await page.evaluate(() => {
    const dados = {
      resumo: {
        trabalhosLancados: 0,
        vendasTotais: 0,
        streamsTotais: 0,
        totalArtistas: 0
      },
      catalogo: [],
      vendas: [],
      streams: [],
      lucrosTrabalhos: [],
      lucrosShows: []
    };

    // 1. Extrair cards de resumo
    const cards = document.querySelectorAll('.widget-rounded-circle');
    cards.forEach((card) => {
      const valorElement = card.querySelector('.text-end b, .text-dark .counter');
      const labelElement = card.querySelector('.text-muted');
      
      if (valorElement && labelElement) {
        const valor = valorElement.textContent.trim().replace(/,/g, '');
        const label = labelElement.textContent.trim();
        
        if (label.includes('Trabalhos lançados')) {
          dados.resumo.trabalhosLancados = parseInt(valor) || 0;
        } else if (label.includes('Vendas totais')) {
          dados.resumo.vendasTotais = parseInt(valor) || 0;
        } else if (label.includes('Streams totais')) {
          dados.resumo.streamsTotais = parseInt(valor) || 0;
        } else if (label.includes('Total de artistas')) {
          dados.resumo.totalArtistas = parseInt(valor) || 0;
        }
      }
    });

    // 2. Extrair Catálogo
    const catalogoTab = document.querySelector('#catalogo');
    if (catalogoTab) {
      const rows = catalogoTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 4) {
          dados.catalogo.push({
            id: cols[0]?.textContent?.trim() || '',
            artista: cols[1]?.textContent?.trim() || '',
            titulo: cols[2]?.textContent?.trim() || '',
            vendas: cols[3]?.textContent?.trim() || ''
          });
        }
      });
    }

    // 3. Extrair Vendas
    const salesTab = document.querySelector('#sales');
    if (salesTab) {
      const rows = salesTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 2) {
          dados.vendas.push({
            artista: cols[0]?.textContent?.trim() || '',
            vendas: cols[1]?.textContent?.trim() || ''
          });
        }
      });
    }

    // 4. Extrair Streams
    const streamsTab = document.querySelector('#streams');
    if (streamsTab) {
      const rows = streamsTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 2) {
          dados.streams.push({
            artista: cols[0]?.textContent?.trim() || '',
            streams: cols[1]?.textContent?.trim() || ''
          });
        }
      });
    }

    // 5. Extrair Lucros Trabalhos
    const lucrosTab = document.querySelector('#lucros');
    if (lucrosTab) {
      const rows = lucrosTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 3) {
          dados.lucrosTrabalhos.push({
            artista: cols[0]?.textContent?.trim() || '',
            dolares: cols[1]?.textContent?.trim() || '',
            fcoins: cols[2]?.textContent?.trim() || ''
          });
        }
      });
    }

    // 6. Extrair Lucros Shows
    const showsTab = document.querySelector('#shows');
    if (showsTab) {
      const rows = showsTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 4) {
          dados.lucrosShows.push({
            artista: cols[0]?.textContent?.trim() || '',
            data: cols[1]?.textContent?.trim() || '',
            show: cols[2]?.textContent?.trim() || '',
            lucros: cols[3]?.textContent?.trim() || ''
          });
        }
      });
    }

    return dados;
  });
}

// FUNÇÃO: Calcular próximo pagamento
function calcularProximoPagamento() {
  const agora = new Date();
  const proximoSexta = new Date(agora);
  
  const diasAteSexta = (5 - agora.getDay() + 7) % 7 || 7;
  proximoSexta.setDate(agora.getDate() + diasAteSexta);
  proximoSexta.setHours(23, 0, 0, 0);
  
  return proximoSexta;
}

// ROTA: Extrair dados da gravadora
app.post('/api/extract-gravadora', async (req, res) => {
  let browser = null;
  
  try {
    console.log('🚀 Iniciando extração...');
    
    browser = await chromium.launch({
      headless: true,  // true em produção, false para debug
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
    
    // Fazer login e ir para página da gravadora
    const urlGravadora = 'https://jogofamous.com/painelgrav?p=catalogs&n=infos';
    await fazerLoginENavegar(page, urlGravadora);
    
    // Extrair dados
    const dados = await extrairDadosGravadora(page);
    
    // Atualizar dados
    dadosGravadora = {
      ...dados,
      ultimaAtualizacao: new Date().toISOString(),
      proximoPagamento: calcularProximoPagamento().toISOString()
    };
    
    console.log('✅ Dados extraídos com sucesso!');
    console.log(`📊 ${dadosGravadora.resumo.totalArtistas} artistas, ${dadosGravadora.resumo.vendasTotais} vendas`);
    
    await browser.close();
    
    res.json({
      success: true,
      dados: dadosGravadora,
      mensagem: 'Dados extraídos com sucesso!'
    });
    
  } catch (error) {
    console.error('❌ Erro:', error);
    if (browser) await browser.close();
    
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

// ROTA: Buscar dados
app.get('/api/dados-gravadora', (req, res) => {
  res.json({
    success: true,
    dados: dadosGravadora,
    ultimaAtualizacao: dadosGravadora.ultimaAtualizacao,
    proximoPagamento: dadosGravadora.proximoPagamento
  });
});

// ROTA: Limpar dados
app.delete('/api/dados-gravadora', (req, res) => {
  dadosGravadora = {
    resumo: { trabalhosLancados: 0, vendasTotais: 0, streamsTotais: 0, totalArtistas: 0 },
    catalogo: [],
    vendas: [],
    streams: [],
    lucrosTrabalhos: [],
    lucrosShows: [],
    ultimaAtualizacao: null,
    proximoPagamento: null
  };
  res.json({ success: true, message: 'Dados limpos!' });
});

// ROTA: Status
app.get('/api/status', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
});