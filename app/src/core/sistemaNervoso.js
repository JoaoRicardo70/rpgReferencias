// ==========================================
// 🧠⚡ SISTEMA NERVOSO — regras puras. Uma Forma cujos nervos são raio (efeito `sistema_nervoso`, propriedade BASE, valor 1 a 3 = até quantos
// Nervos por alvo) junto com o Instinto Superior: o raio que entra em outro corpo vira nervo dele, e o Instinto passa a mover aquele corpo também.
//   • precisa dos DOIS ligados (`sistema_nervoso` e `instinto_superior`) e só vale na luta;
//   • golpe de Raio/Energia que causa dano = +1 Nervo (1 por rodada em cada alvo); contra-ataque que cancela o golpe = +1 além desse (1 por rodada);
//   • um inimigo por vez; `sistema_nervoso_livre` (valor 1) tira o limite por rodada e o de inimigos;
//   • quem tem o dobro do Poder (core/arremessoAutomatico.js > vantagemDePoder) e quem tem `sem_nervos` ignoram tudo;
//   • com mais Poder que o dono, mas menos que o dobro, um teste do alvo só REDUZ o efeito. Nada depende de teste para entrar.
// Onde fica gravado: core/nervos.js (na ficha do alvo). Na do dono: combate.sistemaNervoso = { dono, marco, gratisRodada }.
// `nervos_sem_controle` (valor 1): copiou a Forma sem o controle necessário. Não cria Nervos e sofre no próprio corpo a cada turno (grauSemControle).
// ==========================================
import { valoresDeEfeitos, montarContextoDeCombate, imuneAoEstado } from './efeitosCondicionais.js';
import { forcaDoInstinto } from './instintoSuperior.js';
import { atingidosPeloGolpe } from './adaptacaoTipo.js';
import { chaveElemento } from './elementos.js';
import { getTetoExibidoComFator } from './vitals.js';
import { fatorCustoDosEstados } from './condicoes.js';
import { aplicarEstadoComDuracao } from './duracaoEstados.js';
import { NERVOS_MAXIMO, chaveNervos, ligacaoCom, ligacoesDaFicha, itensDeInstinto } from './nervos.js';

export const ATRIBUTO_SISTEMA_NERVOSO = 'sistema_nervoso';
export const ATRIBUTO_NERVOSO_LIVRE = 'sistema_nervoso_livre';
export const ATRIBUTO_SEM_NERVOS = 'sem_nervos';
export const ATRIBUTO_SEM_CONTROLE = 'nervos_sem_controle';
export const ELEMENTOS_DO_NERVO = ['raio', 'energia'];
export const AURA_POR_NERVO = 2; // % da Aura máxima, por Nervo, no começo do turno do dono
export const VOLTA_POR_NERVO = 5; // % do dano do ligado que volta para o dono, por Nervo
export const CASAS_PASSO_FORCADO = 10;
export const LIMITE_INTENCAO = 160;

const mesma = (a, b) => !!chaveNervos(a) && chaveNervos(a).toLowerCase() === chaveNervos(b).toLowerCase();
const valorDe = (ficha, atributo) => (ficha && typeof ficha === 'object'
    ? Math.max(0, ...valoresDeEfeitos(ficha, atributo, { contexto: montarContextoDeCombate(ficha) }).map(v => Math.floor(Number(v)) || 0)) : 0);

// { teto, livre } do personagem agora, ou null (sem a Forma, sem o Instinto ou sem o controle).
export function sistemaNervosoDe(ficha) {
    const teto = Math.min(NERVOS_MAXIMO, valorDe(ficha, ATRIBUTO_SISTEMA_NERVOSO));
    if (teto <= 0 || forcaDoInstinto(ficha) <= 0 || valorDe(ficha, ATRIBUTO_SEM_CONTROLE) > 0) return null;
    return { teto, livre: valorDe(ficha, ATRIBUTO_NERVOSO_LIVRE) > 0 };
}
export const semNervos = (ficha) => valorDe(ficha, ATRIBUTO_SEM_NERVOS) > 0;

// Todas as ligações de `dono`: [{ alvo, ficha, n, ... }]. `fichas` = { nome: ficha }.
export function ligacoesDoDono(fichas, dono) {
    return Object.entries(fichas || {}).map(([alvo, ficha]) => { const l = ligacaoCom(ficha, dono); return l ? { ...l, alvo, ficha } : null; }).filter(Boolean);
}

// Ligações desta ficha que ninguém mais mantém (o dono descansou, desligou a Forma ou saiu da luta com o app fechado): [{ chave, apagar }]. Na luta a
// marca do que já foi usado na cena fica; fora dela, sai tudo. Dono que não está na mesa carregada não é julgado.
export function ligacoesOrfas(ficha, naLuta, fichaDoDono) {
    return ligacoesDaFicha(ficha).filter((l) => {
        if (!naLuta) return true;
        const dono = fichaDoDono(l.dono);
        return !!dono && !(dono.combate && dono.combate.sistemaNervoso) && (l.n > 0 || l.convite);
    }).map(l => ({ ...l, apagar: !naLuta }));
}

// ---------- Ganhar Nervos ----------

// O golpe do Feed não tirou nada de `alvo` (imune, anulado pela Disputa de Poder)?
const semDano = (e, alvo) => (mesma(e.alvoNome, alvo) && e.danoAplicado !== undefined && !(Number(e.danoAplicado) > 0)) || Object.values(e.alvosSemDano || {}).some(n => mesma(n, alvo));

// O que as entradas novas do Feed dão a `dono`: [{ alvo, por: 'golpe' | 'contra', dano, elemento, chave }], em ordem.
export function ganhosDoFeed(feed, marco, dono) {
    if (!marco) return [];
    const novas = (Array.isArray(feed) ? feed : []).filter(e => e && e._chave && e._chave > marco).sort((a, b) => (a._chave < b._chave ? -1 : 1));
    return novas.flatMap((e) => {
        if (e.tipo === 'dano' && mesma(e.nome, dono) && Number(e.dano) > 0 && ELEMENTOS_DO_NERVO.includes(chaveElemento(e.elemento))) {
            return atingidosPeloGolpe(e, feed).filter(n => !mesma(n, dono) && !semDano(e, n)).map(alvo => ({ alvo, por: 'golpe', dano: Math.floor(Number(e.dano)), elemento: String(e.elemento), chave: e._chave }));
        }
        if (e.tipo === 'acerto' && e.golpeCancelado && !e.porNervos && mesma(e.golpeCancelado, dono) && !mesma(e.nome, dono)) return [{ alvo: e.nome, por: 'contra', dano: 0, chave: e._chave }];
        return [];
    });
}

// Aplica os ganhos. `alvos` = { nome: { ficha, pode } } de quem pode receber (pode = false: aliado, sem nervos, com o dobro do Poder, imune).
// Um inimigo por vez (menos com `livre`): ligar outro solta o anterior, a não ser que o mesmo golpe também tenha acertado o já ligado (área). → { mudou: { nome: { n, golpeRodada?, contraRodada?, dano?, elemento? } }, soltos: [nome] }.
export function aplicarGanhos({ ganhos, alvos, dono, sistema, rodada }) {
    const agora = {};
    Object.entries(alvos || {}).forEach(([nome, a]) => { agora[nome] = { ...(ligacaoCom(a.ficha, dono) || { n: 0, golpeRodada: 0, contraRodada: 0, aliado: false }) }; });
    const mudou = {};
    const soltos = new Set();
    (ganhos || []).forEach(({ alvo, por, dano, elemento, chave }) => {
        const nome = Object.keys(alvos || {}).find(n => mesma(n, alvo));
        const l = nome && agora[nome];
        if (!l || !alvos[nome].pode || l.aliado) return;
        const anotar = (campos) => { Object.assign(l, campos); mudou[nome] = { ...(mudou[nome] || {}), ...campos }; };
        if (!sistema.livre && l.n === 0 && ganhos.some(g => g.chave === chave && g.alvo !== alvo && Object.keys(agora).some(n => mesma(n, g.alvo) && agora[n].n > 0 && !agora[n].aliado))) return;
        const doGolpe = por === 'golpe' ? { dano, elemento } : {};
        if (l.n > 0 && por === 'golpe') anotar(doGolpe);
        const campo = por === 'golpe' ? 'golpeRodada' : 'contraRodada';
        if (l.n >= sistema.teto || (!sistema.livre && l[campo] === rodada)) return;
        if (!sistema.livre && l.n === 0) {
            Object.keys(agora).forEach((n) => {
                if (agora[n] === l || agora[n].aliado || agora[n].n <= 0) return;
                agora[n].n = 0;
                // O que ele já ganhou nesta rodada continua gravado: soltar não zera o limite.
                if (mudou[n]) mudou[n] = { n: 0, golpeRodada: agora[n].golpeRodada, contraRodada: agora[n].contraRodada };
                soltos.add(n);
            });
        }
        soltos.delete(nome);
        anotar({ ...doGolpe, n: l.n + 1, [campo]: rodada });
    });
    return { mudou, soltos: [...soltos] };
}

// Nervo 2: os estados que um golpe de Raio do dono deixa no ligado duram 1 turno a mais.
export function turnosDoNervo(fichaAlvo, dono, elemento) {
    const l = fichaAlvo && ELEMENTOS_DO_NERVO.includes(chaveElemento(elemento)) ? ligacaoCom(fichaAlvo, dono) : null;
    return l && l.n >= 2 && !l.aliado ? 1 : 0;
}

// ---------- Comandos ----------

export const COMANDOS = [
    { id: 'espasmo', grau: 1, icone: '💥', nome: 'Espasmo', texto: 'perde as Ações Bônus até o fim do próximo turno' },
    { id: 'puxar', grau: 1, icone: '⚡', nome: 'Puxar o Fio', texto: 'você surge ao lado do alvo' },
    { id: 'braco', grau: 2, icone: '🦾', nome: 'Braço Morto', texto: 'o próximo ataque do alvo tem Desvantagem' },
    { id: 'reflexo', grau: 2, icone: '🚫', nome: 'Reflexo Roubado', texto: 'perde as Reações até o fim do próximo turno' },
    { id: 'desviar', grau: 3, icone: '🔀', nome: 'Golpe Desviado', texto: 'cancela o golpe ou escolhe quem ele acerta', noGolpe: true },
    { id: 'passo', grau: 3, icone: '👣', nome: 'Passo Forçado', texto: 'move o alvo' },
    { id: 'curto', grau: 3, icone: '🔥', nome: 'Curto-Circuito', texto: 'o dobro do dano do seu último golpe de Raio nele e Incapacitado por 1 turno' },
    { id: 'romper', grau: 3, icone: '🌌', nome: 'Romper o Instinto', texto: 'desliga o Instinto dele até o fim do combate', soInstinto: true },
];
export const comandoPorId = (id) => COMANDOS.find(c => c.id === id) || null;

// Com 3 Nervos, um comando do Nervo 1 ou 2 por rodada não gasta a Reação.
export function comandoGratis({ comando, ligacao, fichaDono, rodada }) {
    if (!comando || comando.grau >= 3 || !ligacao || ligacao.n < 3) return false;
    return Number(fichaDono?.combate?.sistemaNervoso?.gratisRodada || 0) !== rodada;
}

// Por que o comando não pode ser dado agora ('' = pode). `reacoes` = Reações que o dono ainda tem.
export function motivoDoComando({ comando, ligacao, fichaDono, rodada, reacoes, temInstinto = true }) {
    if (!comando || !ligacao || ligacao.aliado || ligacao.n < comando.grau) return 'Faltam Nervos neste alvo.';
    if (!(rodada > 0)) return 'Só durante o combate.';
    if (comando.soInstinto && !temInstinto) return 'O alvo não tem Instinto.';
    if (comando.grau >= 3 && ligacao.usouN3) return 'O comando do Nervo 3 já foi usado neste alvo nesta cena.';
    if (ligacao.comandoRodada === rodada) return 'Só 1 comando por rodada em cada alvo.';
    if (comando.id === 'curto' && !(ligacao.dano > 0)) return 'Falta um golpe de Raio seu que tenha causado dano nele.';
    if (!(reacoes > 0) && !comandoGratis({ comando, ligacao, fichaDono, rodada })) return 'Sem Reação disponível.';
    return '';
}

// O que gravar na ligação depois do comando (o do Nervo 3 queima todos).
export const ligacaoDepoisDoComando = (comando, rodada) => ({ comandoRodada: rodada, ...(comando.grau >= 3 ? { n: 0, usouN3: true } : {}) });

// Alvo com mais Poder (abaixo do dobro): o teste dele contra o do dono decide se o efeito sai reduzido. Empate é do alvo.
export const saiReduzido = ({ poderDono, poderAlvo, testeDono, testeAlvo }) => Number(poderAlvo) > Number(poderDono) && testeAlvo >= testeDono;

export const temInstintoParaRomper = (ficha) => itensDeInstinto(ficha).length > 0;

// ---------- Custo e volta ----------

export const totalDeNervos = (ligacoes) => (ligacoes || []).reduce((s, l) => s + l.n, 0);
export const custoDeManter = (auraMax, ligacoes) => Math.max(0, Number(auraMax) || 0) * AURA_POR_NERVO / 100 * totalDeNervos(ligacoes);

// Quanto da Vida que o ligado perdeu volta para o dono. Nunca passa da mesma % da Vida máxima DELE (um alvo com muito mais Vida não o apaga de
// uma vez) e nunca o deixa abaixo de `piso`. Tudo na mesma escala da barra.
export function danoQueVolta({ perdido, nervos, vidaMaxDono, vidaDono, piso = 1 }) {
    const pct = VOLTA_POR_NERVO * Math.min(NERVOS_MAXIMO, Math.max(0, nervos)) / 100;
    const volta = Math.min(Math.max(0, perdido) * pct, Math.max(0, vidaMaxDono) * pct);
    return Math.max(0, Math.min(Math.floor(volta), Math.floor((Number(vidaDono) || 0) - piso)));
}

// ---------- Turno e fim da luta ----------

const CAMINHOS_DO_ALVO = ['combate/nervos', 'combate/acoesCortadas', 'combate/bracoMorto', 'combate/instintoRompido', 'combate/nervosFritos', 'combate/sistemaNervoso'];

// Começo do turno de `ficha` (muta): o que os comandos deixaram para este turno, a Aura que manter os Nervos custa e o preço de quem copiou a Forma
// sem controle. `ligacoes` = as que ELA mantém nos outros. `causarDano(ficha, bruto)` aplica dano na Vida e devolve os caminhos que mudou. → { textos, caminhos }
export function inicioDeTurnoDosNervos(ficha, { ligacoes = [], causarDano = null } = {}) {
    const textos = []; const caminhos = [];
    const c = ficha && ficha.combate;
    if (!c) return { textos, caminhos };
    if (c.acoesCortadas) {
        ['bonus', 'reacao'].forEach((t) => { if (c.acoesCortadas[t] && ficha.acoes && ficha.acoes[t]) ficha.acoes[t].atual = 0; });
        textos.push('🧠 os Nervos ainda travam o corpo: começa o turno sem ' + ['bonus', 'reacao'].filter(t => c.acoesCortadas[t]).map(t => (t === 'bonus' ? 'Ação Bônus' : 'Reação')).join(' e '));
        delete c.acoesCortadas; caminhos.push('combate/acoesCortadas');
    }
    if (c.instintoRompido && Number(c.instintoRompido.turnos) > 0) {
        const restam = Math.floor(Number(c.instintoRompido.turnos)) - 1;
        if (restam > 0) c.instintoRompido = { ...c.instintoRompido, turnos: restam }; else { delete c.instintoRompido; textos.push('🌌 o Instinto voltou'); }
        caminhos.push('combate/instintoRompido');
    }
    const custo = c.sistemaNervoso && totalDeNervos(ligacoes) > 0 ? custoDeManter(getTetoExibidoComFator('aura', ficha), ligacoes) * fatorCustoDosEstados(ficha, 'aura') : 0;
    if (custo > 0) {
        const atual = Number(ficha.aura && ficha.aura.atual) || 0;
        if (atual >= custo) { ficha.aura.atual = atual - custo; textos.push(`🧠 manteve ${totalDeNervos(ligacoes)} Nervo(s) com Aura`); } else {
            c.sistemaNervoso = { ...c.sistemaNervoso, semAura: true }; // o aparelho do dono solta os ligados (services/sistemaNervoso.js)
            caminhos.push('combate/sistemaNervoso'); textos.push('🧠 sem Aura para manter os Nervos: todos se soltaram');
        }
    }
    const grau = grauSemControle(ficha);
    if (grau > 0) {
        c.nervosFritos = grau; caminhos.push('combate/nervosFritos');
        const doDano = typeof causarDano === 'function' ? causarDano(ficha, Math.floor(getTetoExibidoComFator('vida', ficha) * DANO_SEM_CONTROLE_PCT / 100)) : null;
        if (Array.isArray(doDano)) caminhos.push(...doDano);
        const estado = grau === 2 ? 'membroinutil' : (grau >= 3 ? 'incapacitado' : '');
        if (estado && !imuneAoEstado(ficha, estado)) { aplicarEstadoComDuracao(ficha, estado, 1, 'Nervos sem controle', grau >= 3 ? 1 : null); caminhos.push('condicoes', 'duracaoEstados'); }
        textos.push(`🧠 a Forma sem controle queima os próprios nervos: dano${grau === 2 ? ' e um membro inutilizado' : (grau >= 3 ? ' e Incapacitado' : '')}`);
    } else if (c.nervosFritos) { delete c.nervosFritos; caminhos.push('combate/nervosFritos'); }
    return { textos, caminhos };
}

// A luta acabou: some tudo o que o Sistema Nervoso deixou na ficha (muta). → caminhos mudados.
export function limparNervos(ficha) {
    const c = ficha && ficha.combate;
    if (!c) return [];
    return CAMINHOS_DO_ALVO.filter((caminho) => { const campo = caminho.split('/')[1]; if (c[campo] === undefined || c[campo] === null) return false; delete c[campo]; return true; });
}

// ---------- Sem controle ----------

// O grau que a Forma copiada causa neste turno: 1 = dano; 2 = dano e membro inutilizado; 3 = dano e Incapacitado. 0 = não se aplica.
export function grauSemControle(ficha) {
    if (valorDe(ficha, ATRIBUTO_SEM_CONTROLE) <= 0 || valorDe(ficha, ATRIBUTO_SISTEMA_NERVOSO) <= 0) return 0;
    return Math.min(3, Math.max(0, Math.floor(Number(ficha?.combate?.nervosFritos)) || 0) + 1);
}
export const DANO_SEM_CONTROLE_PCT = 10; // % da Vida máxima por turno
