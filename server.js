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

// Estrutura de dados da gravadora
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

// FUNÇÃO: Login e navegação
async function fazerLoginENavegar(page, urlDestino = null) {
  try {
    await page.goto('https://jogofamous.com/index.php', {
      timeout: 60000,
      waitUntil: 'domcontentloaded'
    });
    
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
    
    console.log("✅ Logado com sucesso!");
    
    if (urlDestino) {
      await page.goto(urlDestino, {
        timeout: 60000,
        waitUntil: 'networkidle'
      });
      console.log(`📍 Navegou para: ${urlDestino}`);
    }
    
    return true;
  } catch (error) {
    console.error('❌ Erro no login:', error);
    throw error;
  }
}

// FUNÇÃO: Extrair dados completos da gravadora
async function extrairDadosGravadora(page) {
  return await page.evaluate(() => {
    const dados = {
      resumo: {},
      catalogo: [],
      vendas: [],
      streams: [],
      lucrosTrabalhos: [],
      lucrosShows: []
    };

    // 1. Extrair cards de resumo
    const cards = document.querySelectorAll('.widget-rounded-circle .card-body .row');
    if (cards.length >= 4) {
      const valores = document.querySelectorAll('.widget-rounded-circle .text-end b');
      const labels = document.querySelectorAll('.widget-rounded-circle .text-muted');
      
      if (valores.length >= 4 && labels.length >= 4) {
        dados.resumo.trabalhosLancados = parseInt(valores[0].textContent.replace(/,/g, '')) || 0;
        dados.resumo.vendasTotais = parseInt(valores[1].textContent.replace(/,/g, '')) || 0;
        dados.resumo.streamsTotais = parseInt(valores[2].textContent.replace(/,/g, '')) || 0;
        dados.resumo.totalArtistas = parseInt(valores[3].textContent.replace(/,/g, '')) || 0;
      }
    }

    // 2. Extrair Catálogo (tab #catalogo)
    const catalogoTab = document.querySelector('#catalogo');
    if (catalogoTab) {
      const rows = catalogoTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 4) {
          dados.catalogo.push({
            id: cols[0].textContent.trim(),
            artista: cols[1].textContent.trim(),
            titulo: cols[2].textContent.trim(),
            vendas: cols[3].textContent.trim()
          });
        }
      });
    }

    // 3. Extrair Vendas (tab #sales)
    const salesTab = document.querySelector('#sales');
    if (salesTab) {
      const rows = salesTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 2) {
          dados.vendas.push({
            artista: cols[0].textContent.trim(),
            vendas: cols[1].textContent.trim()
          });
        }
      });
    }

    // 4. Extrair Streams (tab #streams)
    const streamsTab = document.querySelector('#streams');
    if (streamsTab) {
      const rows = streamsTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 2) {
          dados.streams.push({
            artista: cols[0].textContent.trim(),
            streams: cols[1].textContent.trim()
          });
        }
      });
    }

    // 5. Extrair Lucros Trabalhos (tab #lucros)
    const lucrosTab = document.querySelector('#lucros');
    if (lucrosTab) {
      const rows = lucrosTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 3) {
          dados.lucrosTrabalhos.push({
            artista: cols[0].textContent.trim(),
            dolares: cols[1].textContent.trim(),
            fcoins: cols[2].textContent.trim()
          });
        }
      });
    }

    // 6. Extrair Lucros Shows (tab #shows)
    const showsTab = document.querySelector('#shows');
    if (showsTab) {
      const rows = showsTab.querySelectorAll('table tbody tr');
      rows.forEach(row => {
        const cols = row.querySelectorAll('td');
        if (cols.length >= 4) {
          dados.lucrosShows.push({
            artista: cols[0].textContent.trim(),
            data: cols[1].textContent.trim(),
            show: cols[2].textContent.trim(),
            lucros: cols[3].textContent.trim()
          });
        }
      });
    }

    return dados;
  });
}

// FUNÇÃO: Calcular próximo pagamento (Sexta-feira 23:00)
function calcularProximoPagamento() {
  const agora = new Date();
  const proximaSegunda = new Date(agora);
  
  // Encontrar a próxima sexta-feira
  const diasAteSexta = (5 - agora.getDay() + 7) % 7 || 7; // Se for sexta, pega a próxima
  proximaSegunda.setDate(agora.getDate() + diasAteSexta);
  proximaSegunda.setHours(23, 0, 0, 0);
  
  return proximaSegunda;
}

// ROTA: Extrair dados da gravadora
app.post('/api/extract-gravadora', async (req, res) => {
  let browser = null;
  
  try {
    console.log('🚀 Iniciando extração de dados da gravadora...');
    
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
    
    // Fazer login e ir para a página da gravadora
    const urlGravadora = 'https://jogofamous.com/painelgrav?p=catalogs&n=infos';
    await fazerLoginENavegar(page, urlGravadora);
    
    // Aguardar o conteúdo carregar
    await page.waitForSelector('.card-body.paddingcard', { timeout: 30000 });
    
    // Extrair dados
    const dados = await extrairDadosGravadora(page);
    
    // Atualizar dados globais
    dadosGravadora = {
      ...dados,
      ultimaAtualizacao: new Date().toISOString(),
      proximoPagamento: calcularProximoPagamento().toISOString()
    };
    
    console.log('✅ Dados extraídos com sucesso!');
    console.log(`📊 Resumo: ${dados.resumo.totalArtistas} artistas, ${dados.resumo.vendasTotais} vendas`);
    
    await browser.close();
    
    res.json({
      success: true,
      dados: dadosGravadora,
      mensagem: 'Dados extraídos com sucesso!'
    });
    
  } catch (error) {
    console.error('❌ Erro na extração:', error);
    if (browser) await browser.close();
    
    res.status(500).json({
      success: false,
      error: error.message,
      detalhes: 'Erro ao extrair dados da gravadora.'
    });
  }
});

// ROTA: Buscar dados atuais
app.get('/api/dados-gravadora', (req, res) => {
  res.json({
    success: true,
    dados: dadosGravadora,
    ultimaAtualizacao: dadosGravadora.ultimaAtualizacao,
    proximoPagamento: dadosGravadora.proximoPagamento
  });
});

// ROTA: Buscar apenas resumo
app.get('/api/resumo', (req, res) => {
  res.json({
    success: true,
    resumo: dadosGravadora.resumo,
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
  res.json({ success: true, message: 'Dados limpos com sucesso!' });
});

// ROTA: Status
app.get('/api/status', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    dadosGravadora: {
      artistas: dadosGravadora.resumo.totalArtistas || 0,
      ultimaAtualizacao: dadosGravadora.ultimaAtualizacao
    }
  });
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
  console.log(`📊 Dashboard disponível em http://localhost:${PORT}`);
});