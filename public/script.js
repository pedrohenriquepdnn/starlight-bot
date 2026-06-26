const API_URL = window.location.origin;
let dadosAtuais = [];

// Carregar dados ao iniciar
document.addEventListener('DOMContentLoaded', () => {
    carregarDados();
});

// Event Listeners
document.getElementById('extractBtn').addEventListener('click', extrairDados);
document.getElementById('clearBtn').addEventListener('click', limparDados);
document.getElementById('refreshBtn').addEventListener('click', carregarDados);

// Permitir Enter no input
document.getElementById('urlInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        extrairDados();
    }
});

async function extrairDados() {
    const url = document.getElementById('urlInput').value.trim();
    
    if (!url) {
        alert('Por favor, insira uma URL válida');
        return;
    }
    
    // Validar URL
    try {
        new URL(url);
    } catch {
        alert('URL inválida. Use o formato: https://site.com/pagina');
        return;
    }
    
    // Mostrar loading
    document.getElementById('loading').style.display = 'block';
    document.getElementById('extractBtn').disabled = true;
    document.getElementById('extractBtn').textContent = '⏳ Extraindo...';
    
    try {
        const response = await fetch(`${API_URL}/api/extract`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url })
        });
        
        const data = await response.json();
        
        if (data.success) {
            dadosAtuais = data.dados;
            atualizarTabela(data.dados);
            atualizarStatus(`✅ ${data.total} registros extraídos`, 'success');
        } else {
            throw new Error(data.error || 'Erro ao extrair dados');
        }
        
    } catch (error) {
        console.error('Erro:', error);
        alert(`Erro: ${error.message}`);
        atualizarStatus('❌ Erro na extração', 'error');
    } finally {
        // Esconder loading
        document.getElementById('loading').style.display = 'none';
        document.getElementById('extractBtn').disabled = false;
        document.getElementById('extractBtn').textContent = '🔍 Extrair Dados';
    }
}

async function carregarDados() {
    try {
        const response = await fetch(`${API_URL}/api/dados`);
        const data = await response.json();
        
        dadosAtuais = data.dados;
        atualizarTabela(data.dados);
        atualizarStatus(`📊 ${data.total} registros carregados`, 'info');
        
    } catch (error) {
        console.error('Erro ao carregar dados:', error);
        atualizarStatus('❌ Erro ao carregar dados', 'error');
    }
}

async function limparDados() {
    if (!confirm('Tem certeza que deseja limpar todos os dados?')) return;
    
    try {
        const response = await fetch(`${API_URL}/api/dados`, {
            method: 'DELETE'
        });
        
        const data = await response.json();
        
        if (data.success) {
            dadosAtuais = [];
            atualizarTabela([]);
            atualizarStatus('🗑️ Dados limpos', 'info');
        }
        
    } catch (error) {
        console.error('Erro ao limpar dados:', error);
        alert('Erro ao limpar dados');
    }
}

function atualizarTabela(dados) {
    const tbody = document.getElementById('tableBody');
    
    if (!dados || dados.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3" class="empty-message">
                    Nenhum dado extraído ainda
                </td>
            </tr>
        `;
        document.getElementById('dadosCount').textContent = '0 registros';
        return;
    }
    
    // Construir cabeçalho dinâmico
    const thead = document.querySelector('#dataTable thead');
    const headers = dados[0] || [];
    
    if (headers.length > 0) {
        thead.innerHTML = `
            <tr>
                ${headers.map(h => `<th>${h}</th>`).join('')}
            </tr>
        `;
    }
    
    // Construir corpo
    let html = '';
    dados.forEach((linha, index) => {
        if (index === 0) return; // Pular cabeçalho se já estiver incluso
        html += `<tr>`;
        if (Array.isArray(linha)) {
            linha.forEach(celula => {
                html += `<td>${celula || '-'}</td>`;
            });
        } else {
            // Se for objeto, converter para array
            const valores = Object.values(linha);
            valores.forEach(val => {
                html += `<td>${val || '-'}</td>`;
            });
        }
        html += `</tr>`;
    });
    
    tbody.innerHTML = html || `
        <tr>
            <td colspan="3" class="empty-message">
                Nenhum dado disponível
            </td>
        </tr>
    `;
    
    document.getElementById('dadosCount').textContent = `${dados.length} registros`;
}

function atualizarStatus(mensagem, tipo = 'info') {
    const statusEl = document.getElementById('status');
    const emojis = {
        success: '✅',
        error: '❌',
        info: 'ℹ️'
    };
    
    statusEl.textContent = `${emojis[tipo] || '🟢'} ${mensagem}`;
}