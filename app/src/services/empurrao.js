// ==========================================
// 👊 Gravar e apagar pedidos de arremesso no cenário da mesa (cenario.empurroes[id]). Regras em core/empurrao.js e
// core/arremessoAutomatico.js.
// ==========================================
import useStore from '../stores/useStore';
import { salvarCaminhosDoCenario, enviarParaFeed } from './firebase-sync';
import { normalizarEmpurrao, normalizarTecnica, posicaoDaFicha, LIMITE_PEDIDOS } from '../core/empurrao';
import { ehNomeFantasma } from '../core/ilusoes';
import { temImunidadeTotal } from '../core/gatilhosAplicar';
import { bloqueioPorImunidade } from '../core/marcas';
import { motivoDoArremesso, casasDoArremesso, arremessoAutomaticoLigado } from '../core/arremessoAutomatico';

// Cada pedido é gravado no próprio caminho: dois jogadores empurrando ao mesmo tempo não se apagam.
export function gravarNoCenario(alteracoes) {
    Promise.resolve(salvarCaminhosDoCenario(alteracoes)).catch(() => {});
}

// `atacante` acertou os `alvos`. `casas` = o "Empurra" da técnica (0 = golpe comum). `dados[alvo]` = { pct (% da Vida
// máxima que o golpe tirou), vantagem (core/arremessoAutomatico.js > vantagemDePoder), dano, anulado }.
// Com o automático ligado entra quem o golpe arremessa; desligado, só os "Empurra" (o Mestre confirma no Mapa).
// Só vale para quem está no Mapa da cena ativa. Devolve os nomes que entraram. Nunca lança: é um extra do golpe.
// `marcas` = as do golpe (core/marcas.js): quem é imune exceto a certas marcas só é empurrado por golpe com elas.
export function pedirEmpurrao({ atacante, alvos, casas, fonte, dados = {}, tecnica, marcas = [] }) {
    try {
        const n = normalizarEmpurrao(casas);
        const tec = n ? normalizarTecnica(tecnica) : null; // Puxa, atributos, dificuldade e requisito da Técnica
        const daTecnica = tec ? { tec } : {};
        if (!atacante) return [];
        const st = useStore.getState();
        const auto = arremessoAutomaticoLigado(st.cenario);
        if (!n && !auto) return [];
        const cenaId = st.cenario?.ativa || 'default';
        const fichaDe = (nome) => (nome === st.meuNome ? st.minhaFicha : st.personagens?.[nome]);
        // Quem está com Imunidade total (ou imune a golpes sem a marca certa) não é empurrado.
        const noMapa = [...new Set(alvos || [])].filter(a => a && a !== atacante && !ehNomeFantasma(a) && posicaoDaFicha(fichaDe(a), cenaId) && !temImunidadeTotal(fichaDe(a)) && !bloqueioPorImunidade(fichaDe(a), marcas));
        const entram = noMapa.map((alvo) => {
            const d = dados[alvo] || {};
            if (d.anulado) return null; // o golpe não surtiu efeito
            if (!auto) return { alvo, casas: n, ...daTecnica };
            const golpe = { empurrao: n, pctVida: d.pct || 0, vantagem: d.vantagem || 0, dano: d.dano || 0 };
            if (!motivoDoArremesso(golpe)) return null;
            return { alvo, casas: casasDoArremesso(golpe), auto: true, ...(n ? { empurra: true } : {}), ...daTecnica, pct: Math.round(golpe.pctVida * 10) / 10, vantagem: golpe.vantagem };
        }).filter(Boolean);
        if (entram.length === 0) return [];
        const agora = Date.now();
        const novos = entram.map((entrada, i) => {
            const id = `emp_${agora.toString(36)}_${i}_${Math.floor(Math.random() * 1e4).toString(36)}`;
            return { id, atacante, ...entrada, fonte: String(fonte || 'Golpe').slice(0, 60), cenaId, criadoEm: agora + i };
        });
        const alteracoes = Object.fromEntries(novos.map(p => [`empurroes/${p.id}`, p]));
        // Pedidos esquecidos não se acumulam: os mais antigos saem.
        const todos = [...Object.values(st.cenario?.empurroes || {}).filter(Boolean), ...novos].sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
        todos.slice(0, Math.max(0, todos.length - LIMITE_PEDIDOS)).forEach(p => { alteracoes[`empurroes/${p.id}`] = null; });
        gravarNoCenario(alteracoes);
        // No automático não há aviso: o resultado aparece no próprio combate.
        if (auto) return entram.map(e => e.alvo);
        enviarParaFeed({
            tipo: 'sistema', nome: 'SISTEMA', ts: agora, privado: true, rotuloPrivado: '👊 Empurrão esperando você no Mapa',
            texto: `👊 ${atacante} ${tec?.puxa ? 'puxa' : 'empurra'} ${entram.map(e => e.alvo).join(', ')} por ${n} casa(s) (${fonte || 'golpe'}). Confirme o arremesso no Mapa.`,
        });
        return entram.map(e => e.alvo);
    } catch (e) {
        console.warn('Não foi possível pedir o empurrão', e);
        return [];
    }
}

export function removerEmpurrao(id) {
    if (!id || !useStore.getState().cenario?.empurroes?.[id]) return;
    gravarNoCenario({ [`empurroes/${id}`]: null });
}
