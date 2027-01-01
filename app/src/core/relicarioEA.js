// ==========================================
// ⚔️ EA (Scathach Tilith) — versão Terra 0, LV20 do documento do Natsu, no formato do Relicário (lógica pura).
// O Mestre preenche a relíquia com um clique, mas SÓ o que está vazio: cântico, passivas, runas, Formas Base e Formas Verdadeiras.
// Nos Buffs de cada estágio, acrescenta os que faltam (pelo nome), sem apagar nem repetir: o Poder direto da Runa de Multiplicação
// (Base x10, Verdadeira x20, Fantasma x40, Geral) e as passivas que o sistema entende (Crítico 14, Fatal 19-20, Postura perfeita);
// nos Estados ao acertar, o Envenenado a cada ataque, se o estágio ainda não aplica nenhum estado.
// O que já foi escrito à mão (nome, epíteto, dano, imagens, buffs, qualquer lista já começada) nunca é trocado.
// O texto vem de core/pacotes/natsuEA.json (gerado do documento); o dano do documento fica só como referência.
// ==========================================
import ea from './pacotes/natsuEA.json';

export const EA_LV20 = ea;
export const CAMPOS_EA = [
    { campo: 'cantico', rotulo: 'Cântico' },
    { campo: 'passivas', rotulo: 'Passivas' },
    { campo: 'runas', rotulo: 'Runas' },
    { campo: 'formas', rotulo: 'Formas Base' },
    { campo: 'formasVerdadeiras', rotulo: 'Formas Verdadeiras' },
    { campo: 'efeitosEstados', rotulo: 'Buffs da EA (Runa, Crítico, Postura, Envenenado)' },
];

// O estágio Fantasma Nobre só entra na relíquia que é o Fantasma Nobre (`chave` 'fantasmaNobre'); sem `chave`, só com acessoFantasma.
// Na Arma Espiritual, um bloco 'fantasma' faria a arma parecer guardar o 3º estágio (core/acessoArmaEspiritual.js > armaTemTerceiroEstagio).
const incluiFantasma = (r, chave) => (chave ? chave === 'fantasmaNobre' : !!(r && r.acessoFantasma));
const nomeDoBuff = (e) => String((e && e.nome) || '').trim().toLowerCase();
// "Lugar" do Buff: um que o Mestre escreveu com outro nome no mesmo atributo + propriedade + escopo já conta (a Runa escrita como
// "Poder x10" não ganha outra "Runa: Multiplicação de dano", que somaria x20).
const lugarDoBuff = (e) => `${String((e && e.atributo) || '').toLowerCase()}|${String((e && e.propriedade) || '').toLowerCase()}|${String((e && e.escopo) || '').toLowerCase()}`;

// O que falta em cada estágio: { [estagio]: { efeitos: [buffs da EA ausentes pelo nome], aplicaEstados: [...] | null } }.
function faltaNosEstagios(r, chave) {
    const doc = (EA_LV20.efeitosEstados && typeof EA_LV20.efeitosEstados === 'object') ? EA_LV20.efeitosEstados : {};
    const atuais = r && r.efeitosEstados && typeof r.efeitosEstados === 'object' ? r.efeitosEstados : {};
    const saida = {};
    Object.keys(doc).forEach(est => {
        if (est === 'fantasma' && !incluiFantasma(r, chave)) return;
        const bloco = atuais[est] && typeof atuais[est] === 'object' ? atuais[est] : {};
        const atuaisDoEstagio = (Array.isArray(bloco.efeitos) ? bloco.efeitos : []).filter(Boolean);
        const tem = new Set(atuaisDoEstagio.map(nomeDoBuff));
        const lugares = new Set(atuaisDoEstagio.map(lugarDoBuff));
        const efeitos = (Array.isArray(doc[est] && doc[est].efeitos) ? doc[est].efeitos : []).filter(e => !tem.has(nomeDoBuff(e)) && !lugares.has(lugarDoBuff(e)));
        const semEstados = !(Array.isArray(bloco.aplicaEstados) && bloco.aplicaEstados.length > 0);
        const aplicaEstados = semEstados && Array.isArray(doc[est].aplicaEstados) && doc[est].aplicaEstados.length ? doc[est].aplicaEstados : null;
        if (efeitos.length || aplicaEstados) saida[est] = { efeitos, aplicaEstados };
    });
    return saida;
}

const texto = (v) => String(v == null ? '' : v).trim();
const vazio = (v) => (Array.isArray(v) ? v.length === 0 : !texto(v));

// A relíquia é a EA? (pelo nome: "EA-Scathach Tilith", "EA", "Scathach Tilith"...)
export function ehAEA(reliquia) {
    const nome = texto(reliquia && reliquia.nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return /scathach/.test(nome) || /(^|[^a-z])ea([^a-z]|$)/.test(nome);
}

// Campos da relíquia ainda vazios que a EA LV20 tem para preencher: [{ campo, rotulo }].
// `chave` (opcional): de qual relíquia da ficha ('armaEspiritual' ou 'fantasmaNobre').
export function oQueFaltaNaEA(reliquia, chave) {
    const r = reliquia && typeof reliquia === 'object' ? reliquia : {};
    return CAMPOS_EA.filter(({ campo }) => (campo === 'efeitosEstados' ? Object.keys(faltaNosEstagios(r, chave)).length > 0 : vazio(r[campo]) && !vazio(EA_LV20[campo])));
}

// Preenche (mutável, dentro do Immer) só os campos vazios. Devolve os rótulos preenchidos.
export function preencherEA(reliquia, agora = Date.now(), chave) {
    if (!reliquia || typeof reliquia !== 'object') return [];
    let id = Number(agora) || Date.now();
    const novoId = () => id++;
    const feitos = [];
    oQueFaltaNaEA(reliquia, chave).forEach(({ campo, rotulo }) => {
        const valor = EA_LV20[campo];
        if (campo === 'cantico') reliquia.cantico = valor;
        else if (campo === 'efeitosEstados') {
            // Acrescenta só o que falta: Buffs ausentes pelo nome (os escritos à mão ficam) e, se o estágio não aplica nenhum
            // estado, os Estados ao acertar da EA. O Suporte do bloco fica como está.
            const falta = faltaNosEstagios(reliquia, chave);
            if (!reliquia.efeitosEstados || typeof reliquia.efeitosEstados !== 'object') reliquia.efeitosEstados = {};
            Object.entries(falta).forEach(([est, { efeitos, aplicaEstados }]) => {
                if (!reliquia.efeitosEstados[est] || typeof reliquia.efeitosEstados[est] !== 'object') reliquia.efeitosEstados[est] = {};
                const bloco = reliquia.efeitosEstados[est];
                if (efeitos.length) bloco.efeitos = [...(Array.isArray(bloco.efeitos) ? bloco.efeitos : []), ...efeitos.map(e => ({ ...e }))];
                if (aplicaEstados) bloco.aplicaEstados = aplicaEstados.map(e => ({ ...e }));
            });
        }
        else if (campo === 'passivas' || campo === 'runas') reliquia[campo] = valor.map(t => ({ id: novoId(), texto: t }));
        else {
            reliquia[campo] = valor.map(f => ({
                id: novoId(), nome: f.nome, dano: f.dano || '', img: '',
                configs: (f.configs || []).map(c => ({ id: novoId(), nome: c.nome, desc: c.desc || '', img: '' })),
            }));
        }
        feitos.push(rotulo);
    });
    return feitos;
}
