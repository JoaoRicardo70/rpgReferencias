// ==========================================
// ✨ USAR SUPORTE — cura e buffs (core/suporte.js) em quem usa e/ou em aliados. O plano é puro (planejarUsoSuporte); usarSuporte
// grava: em MIM pela ficha local (updateFicha), nos aliados só os campos que mudam (salvarCamposPersonagem), nunca a ficha inteira.
// ==========================================
import { salvarCamposPersonagem, enviarParaFeed } from './firebase-sync';
import { suporteDoItem, ehConsumivel, quantidadeDoConsumivel, destinatariosPermitidos, calcularCuraSuporte, calcularEscudoSuporte, rolarRestauraSuporte, somarBuffTemporario } from '../core/suporte';
import { adicionarEscudo, removerEscudo } from '../core/escudos';
import { sanitizarNome } from '../stores/useStore';
import { calcularEficaciaCura } from '../core/engine';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';
import { getVidaMaxExibidaFicha } from '../core/danoProporcional';
import { danoExibidoParaBruto, getVitalMxDisplay, getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS } from '../core/vitals';
import { descreverBuff } from '../core/combos';
import { fatorCustoDosEstados } from '../core/condicoes';
import { motivoCustosBloqueados } from '../core/bloqueioDepois';
import { gastarAcoes, acoesEmFalta } from '../core/acoesTecnica';
import { registrarGastoDeEnergia } from '../core/zenkaiMedicao';
import { paraBarra, vidaMaxEmPontos } from '../core/vidaCombate';
import { fatorDaFicha } from './vidaCombate';

export const ROTULO_ENERGIA_SUPORTE = { mana: 'Mana', aura: 'Aura', chakra: 'Chakra', corpo: 'Corpo' };

// Soma `ganho` (bruto) à energia sem passar do teto nem baixar quem já está acima dele.
export const somarEnergia = (atual, ganho, teto) => Math.max(atual, Math.min(teto, atual + ganho));

// Quem recebe o quê. `fichas` = { nome: ficha } de todos (inclui a minha). `ajustarBuffs(nome, buffs, duracao)` (opcional) devolve os deste alvo. Devolve { erro } ou { receptores, custo }.
export function planejarUsoSuporte({ item, meuNome, fichas, aliados = [], agora = Date.now(), rolar, ajustarBuffs = null }) {
    const s = suporteDoItem(item);
    if (!s) return { erro: 'Este item não tem Cura, Energia, Escudo nem Buffs configurados.' };
    if (s.modo === 'passivo') return { erro: 'Este suporte é passivo: ele já está ligado enquanto o Poder/Item estiver em uso.' };
    const dest = destinatariosPermitidos(s, aliados);
    const nomes = [...(dest.eu ? [meuNome] : []), ...dest.aliados.filter(n => n !== meuNome)];
    if (nomes.length === 0) return { erro: s.alvos === 'si' ? 'Sem destinatário.' : 'Escolha pelo menos um aliado.' };
    const receptores = [];
    nomes.forEach((nome, i) => {
        const ficha = fichas[nome];
        if (!ficha) return;
        const r = { nome, energias: [], vidaNova: null, cura: null, buffsNovos: null, escudo: null, escudosNovos: null };
        // ❤️‍🔥 Vida de Combate: cura e escudo são contados em pontos de golpe (a parte em % da Vida continua a mesma fração da barra).
        const fatorVida = fatorDaFicha(ficha);
        const vidaEmPontos = vidaMaxEmPontos(getVidaMaxExibidaFicha(ficha) || 0, fatorVida);
        if (s.cura) {
            const cura = calcularCuraSuporte(s, { vidaMaxExibida: vidaEmPontos, eficacia: calcularEficaciaCura(ficha), rolar, fichaDeQuemUsa: fichas[meuNome] });
            const maxBruto = getVidaMaxBrutaNpc(ficha);
            const atual = Number(ficha.vida && ficha.vida.atual);
            if (Number.isFinite(atual) && maxBruto > 0) {
                // Curar nunca baixa a Vida (ela pode estar acima do teto, por Forma ou buff que acabou).
                r.vidaNova = Math.max(atual, Math.min(maxBruto, atual + danoExibidoParaBruto(paraBarra(cura.total, fatorVida))));
                r.cura = cura;
            }
        }
        if (s.restaura) {
            const ganho = rolarRestauraSuporte(s, rolar);
            ganho.energias.forEach((key) => {
                const teto = getTetoExibidoComFator(key, ficha);
                if (!ficha[key] || !(teto > 0)) return;
                // Quem usa também pode estar pagando o custo com esta energia: ela só volta depois do gasto.
                r.energias.push({ key, teto, atual: Number(ficha[key].atual) || 0, ganho: danoExibidoParaBruto(ganho.pontos) + teto * (ganho.perc / 100) });
            });
        }
        if (s.buffs.length > 0) {
            const { buffs, duracao } = (ajustarBuffs && ajustarBuffs(nome, s.buffs, s.duracao)) || s;
            if (buffs !== s.buffs) { r.buffsAplicados = buffs; r.duracaoAplicada = duracao; }
            r.buffsNovos = somarBuffTemporario(ficha.buffsTemporarios, { id: `${item.id}_${agora}_${i}`, nome: item.nome, fonte: meuNome, efeitos: buffs, duracao, duracaoModo: s.duracaoModo });
        }
        if (s.escudo) {
            // 🛡️ Escudo/Vida temporária para o aliado (core/escudos.js): valor fixo + % da Vida máxima DELE. Mesmo id = renova (não soma); lista cheia = sem espaço.
            const e = calcularEscudoSuporte(s, vidaEmPontos);
            if (e.total > 0) {
                const id = `esc_sup_${sanitizarNome(meuNome)}_${item.id}`;
                const tmp = { escudos: Array.isArray(ficha.escudos) ? JSON.parse(JSON.stringify(ficha.escudos)) : undefined };
                removerEscudo(tmp, id);
                if (adicionarEscudo(tmp, { id, nome: String(item.nome || 'Escudo').slice(0, 40), valor: e.total, tipo: e.tipo })) { r.escudo = e; r.escudosNovos = tmp.escudos; }
                else r.escudo = { ...e, semEspaco: true };
            }
        }
        receptores.push(r);
    });
    const eu = fichas[meuNome];
    const custo = s.custoPercentual > 0 && eu ? { energia: s.energia, valor: Math.floor(getVitalMxDisplay(s.energia, eu) * (s.custoPercentual / 100) * fatorCustoDosEstados(eu, s.energia)) } : { energia: s.energia, valor: 0 };
    // O que cada energia fica de verdade (teto e custo do próprio uso já contados).
    // Quem já está cheio não muda: sem gravação nem texto.
    receptores.forEach((r) => { r.energias = r.energias.filter((e) => {
        const antes = Math.max(0, e.atual - (r.nome === meuNome && custo.energia === e.key ? custo.valor : 0));
        e.novo = somarEnergia(antes, e.ganho, e.teto);
        e.exibido = Math.floor((e.novo - antes) / FATOR_EXIBICAO_VITAIS);
        return e.novo !== antes;
    }); });
    return { suporte: s, receptores, custo };
}

export function descreverUsoSuporte(plano, nomeItem, meuNome) {
    const partes = plano.receptores.map((r) => {
        const o = [];
        if (r.cura) o.push(`curou ${r.cura.total.toLocaleString('pt-BR')}`);
        const energias = r.energias.filter(e => e.exibido > 0);
        if (energias.length > 0) o.push(`recuperou ${energias.map(e => `${e.exibido.toLocaleString('pt-BR')} de ${ROTULO_ENERGIA_SUPORTE[e.key]}`).join(', ')}`);
        if (r.escudo) o.push(r.escudo.semEspaco ? 'sem espaço para o escudo' : `${r.escudo.tipo === 'vidaTemporaria' ? 'Vida temporária' : 'escudo'} de ${r.escudo.total.toLocaleString('pt-BR')}`);
        if (r.buffsNovos && plano.suporte.buffs.length > 0) o.push(`buffs (${plano.suporte.buffs.map(descreverBuff).join('; ')})${plano.suporte.duracao > 0 ? ` por ${plano.suporte.duracao} turno(s)` : (plano.suporte.duracaoModo === 'combate' ? ' até o fim do combate' : '')}`);
        return `${r.nome}: ${o.join(' + ') || 'nada'}`;
    });
    return `✨ ${meuNome} usou ${nomeItem}! ${partes.join(' · ')}`;
}

// Executa: paga custo/Ação, grava em cada receptor e avisa no Feed. `ctx` = { meuNome, minhaFicha, personagens, updateFicha, salvarFichaSilencioso, avisar }.
export function usarSuporte({ item, aliados, ctx }) {
    const { meuNome, minhaFicha, personagens, updateFicha, salvarFichaSilencioso } = ctx;
    const gasta = ehConsumivel(item);
    let restam = 0;
    if (gasta) {
        const naMochila = (minhaFicha.inventario || []).find(i => i && String(i.id) === String(item.id));
        if (!naMochila) return { erro: `${item.nome || 'Este item'} não está mais na mochila.` };
        if (quantidadeDoConsumivel(naMochila) <= 0) return { erro: `Acabou: não resta nenhum(a) ${item.nome || 'item'}.` };
        restam = quantidadeDoConsumivel(naMochila) - 1;
    }
    const plano = planejarUsoSuporte({ item, meuNome, fichas: { ...(personagens || {}), [meuNome]: minhaFicha }, aliados });
    if (plano.erro) return { erro: plano.erro };
    const { suporte: s, custo } = plano;
    const bloqueio = motivoCustosBloqueados(minhaFicha, [custo]);
    if (bloqueio) return { erro: bloqueio };
    if (custo.valor > 0 && (Number(minhaFicha[custo.energia] && minhaFicha[custo.energia].atual) || 0) < custo.valor) {
        return { erro: `Sem ${custo.energia.toUpperCase()} para pagar (${custo.valor.toLocaleString('pt-BR')}).` };
    }
    if (s.acao !== 'nenhuma') {
        const falta = acoesEmFalta(minhaFicha, [s.acao]);
        if (falta.length > 0 && !window.confirm(`Sem ${falta.join(' e ')} disponível. Usar mesmo assim?`)) return { cancelado: true };
    }
    plano.receptores.forEach((r) => {
        if (r.nome === meuNome) return;
        const campos = {};
        if (r.vidaNova !== null) campos['vida/atual'] = r.vidaNova;
        r.energias.forEach(e => { campos[`${e.key}/atual`] = e.novo; });
        if (r.buffsNovos) campos.buffsTemporarios = r.buffsNovos;
        if (r.escudosNovos) campos.escudos = r.escudosNovos;
        if (Object.keys(campos).length > 0) salvarCamposPersonagem(r.nome, campos);
    });
    const meu = plano.receptores.find(r => r.nome === meuNome);
    updateFicha((f) => {
        if (custo.valor > 0 && f[custo.energia]) { f[custo.energia].atual = Math.max(0, (f[custo.energia].atual || 0) - custo.valor); registrarGastoDeEnergia(f, { drenos: [{ key: custo.energia, valor: custo.valor }] }); /* 💥 Zenkai */ }
        if (s.acao !== 'nenhuma') gastarAcoes(f, [s.acao]);
        if (gasta) {
            const doInventario = (f.inventario || []).find(i => i && String(i.id) === String(item.id));
            if (doInventario) doInventario.quantidade = Math.max(0, quantidadeDoConsumivel(doInventario) - 1);
        }
        if (meu) {
            if (meu.vidaNova !== null && f.vida) f.vida.atual = meu.vidaNova;
            meu.energias.forEach(e => { if (f[e.key]) f[e.key].atual = e.novo; });
            if (meu.buffsNovos) f.buffsTemporarios = meu.buffsNovos;
            if (meu.escudosNovos) f.escudos = meu.escudosNovos;
        }
    });
    salvarFichaSilencioso();
    const texto = `${descreverUsoSuporte(plano, item.nome || 'um item', meuNome)}${gasta ? ` (resta ${restam})` : ''}`;
    enviarParaFeed({ tipo: 'sistema', nome: meuNome, texto });
    return { texto };
}
