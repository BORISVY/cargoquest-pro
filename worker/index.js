require('dotenv').config();
const axios = require('axios');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const GOWA_BASE_URL = process.env.GOWA_BASE_URL || 'http://localhost:8080';
const GOWA_SEND_ENDPOINT = process.env.GOWA_SEND_ENDPOINT || '/api/send';
const POLL_INTERVAL = parseInt(process.env.POLL_INTERVAL || '5000', 10);

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('ERRO: Defina SUPABASE_URL e SUPABASE_KEY no arquivo .env');
  process.exit(1);
}

// Client HTTP para o Supabase (REST API)
const supabase = axios.create({
  baseURL: SUPABASE_URL,
  headers: {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
  },
});

/**
 * Busca notificações ainda pendentes no Supabase
 */
async function buscarPendentes() {
  const response = await supabase.get('/rest/v1/notificacoes_whatsapp_carga', {
    params: {
      status: 'eq.pendente',
      order: 'criado_em.asc',
    },
    headers: {
      Prefer: 'return=representation',
    },
  });
  return response.data || [];
}

/**
 * Envia a mensagem via API local do GOWA/OpenWA
 */
async function enviarGOWA(numero, mensagem) {
  const resposta = await axios.post(
    `${GOWA_BASE_URL}${GOWA_SEND_ENDPOINT}`,
    {
      phone: numero,
      message: mensagem,
    },
    {
      timeout: 30000,
    }
  );
  return resposta.status === 200 || resposta.status === 201 || resposta.status === 202;
}

/**
 * Atualiza o status de uma notificação no Supabase
 */
async function atualizarStatus(id, novoStatus, erro = null) {
  const payload = {
    status: novoStatus,
    erro: erro || null,
  };
  if (novoStatus === 'enviado') {
    payload.enviado_em = new Date().toISOString();
  }

  await supabase.patch(
    `/rest/v1/notificacoes_whatsapp_carga?id=eq.${id}`,
    payload,
    {
      headers: {
        Prefer: 'return=minimal',
      },
    }
  );
}

/**
 * Monta o texto da mensagem de aviso
 */
function montarMensagem(n) {
  const dataHora = new Date(n.criado_em).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return [
    '🚛 *Carga Carregada*',
    '',
    `📅 Data/Hora: ${dataHora}`,
    `🚚 Motorista: ${n.motorista || 'Não informado'}`,
    `📍 Região de entrega: ${n.regiao || 'Não informado'}`,
    `📦 Metragem cúbica: ${n.metragem_cubica != null ? n.metragem_cubica : 'Não informado'} m³`,
    '',
    'Este aviso foi enviado automaticamente pelo sistema de cargas.',
  ].join('\n');
}

/**
 * Loop principal: consulta o Supabase e envia via GOWA
 */
async function processarFila() {
  try {
    const pendentes = await buscarPendentes();

    for (const notificacao of pendentes) {
      try {
        const mensagem = montarMensagem(notificacao);
        const ok = await enviarGOWA(notificacao.numero, mensagem);

        await atualizarStatus(notificacao.id, ok ? 'enviado' : 'erro', ok ? null : 'Falha no envio GOWA');

        console.log(
          `[${new Date().toISOString()}] ${notificacao.numero} → ${ok ? 'ENVIADO' : 'ERRO'} (carga ${notificacao.carga_id})`
        );
      } catch (erro) {
        console.error(
          `[${new Date().toISOString()}] Erro ao processar notificação ${notificacao.id}:`,
          erro.message
        );
        try {
          await atualizarStatus(notificacao.id, 'erro', erro.message);
        } catch (e) {
          console.error('Não foi possível registrar erro no Supabase:', e.message);
        }
      }
    }
  } catch (erro) {
    console.error(`[${new Date().toISOString()}] Erro ao buscar pendentes:`, erro.message);
  }
}

/**
 * Inicia o worker com polling contínuo
 */
async function iniciar() {
  console.log('╔════════════════════════════════════════╗');
  console.log('║  Worker WhatsApp — Carga Carregada    ║');
  console.log('╠════════════════════════════════════════╣');
  console.log(`║  Supabase : ${SUPABASE_URL}`);
  console.log(`║  GOWA     : ${GOWA_BASE_URL}`);
  console.log(`║  Intervalo: ${POLL_INTERVAL} ms`);
  console.log('╚════════════════════════════════════════╝');

  // Executa imediatamente e depois em intervalo
  await processarFila();
  setInterval(processarFila, POLL_INTERVAL);
}

iniciar().catch((erro) => {
  console.error('Erro fatal ao iniciar worker:', erro);
  process.exit(1);
});
