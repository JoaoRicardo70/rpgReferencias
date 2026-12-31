// ==========================================
// ⚔️ EA (Scathach Tilith) — versão Terra 0, LV20 do documento do Natsu, no formato do Relicário (lógica pura).
// O Mestre preenche a relíquia com um clique, mas SÓ o que está vazio: cântico, passivas, runas, Formas Base, Formas Verdadeiras
// e o Poder direto da Runa de Multiplicação (Buffs de cada estágio: Base x10, Verdadeira x20, Fantasma x40, todos Geral).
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
    { campo: 'efeitosEstados', rotulo: 'Poder direto da Runa' },
];

// Estágios da relíquia que ainda não têm nenhum Buff e que a EA LV20 preenche.
// O estágio Fantasma Nobre só entra na relíquia que é o Fantasma Nobre (`chave` 'fantasmaNobre'); sem `chave`, só com acessoFantasma.
// Na Arma Espiritual, um bloco 'fantasma' faria a arma parecer guardar o 3º estágio (core/acessoArmaEspiritual.js > armaTemTerceiroEstagio).
const incluiFantasma = (r, chave) => (chave ? chave === 'fantasmaNobre' : !!(r && r.acessoFantasma));
function estagiosSemBuff(r, chave) {
    const doc = (EA_LV20.efeitosEstados && typeof EA_LV20.efeitosEstados === 'object') ? EA_LV20.efeitosEstados : {};
    const atuais = r && r.efeitosEstados && typeof r.efeitosEstados === 'object' ? r.efeitosEstados : {};
    return Object.keys(doc).filter(est => {
        if (est === 'fantasma' && !incluiFantasma(r, chave)) return false;
        const bloco = atuais[est];
        const tem = bloco && typeof bloco === 'object' && Array.isArray(bloco.efeitos) && bloco.efeitos.length > 0;
        return !tem && Array.isArray(doc[est] && doc[est].efeitos) && doc[est].efeitos.length > 0;
    });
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
    return CAMPOS_EA.filter(({ campo }) => (campo === 'efeitosEstados' ? estagiosSemBuff(r, chave).length > 0 : vazio(r[campo]) && !vazio(EA_LV20[campo])));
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
            // Só o estágio sem nenhum Buff; os Estados ao acertar e o Suporte do bloco ficam como estão.
            const estagios = estagiosSemBuff(reliquia, chave);
            if (!reliquia.efeitosEstados || typeof reliquia.efeitosEstados !== 'object') reliquia.efeitosEstados = {};
            estagios.forEach(est => {
                if (!reliquia.efeitosEstados[est] || typeof reliquia.efeitosEstados[est] !== 'object') reliquia.efeitosEstados[est] = {};
                reliquia.efeitosEstados[est].efeitos = valor[est].efeitos.map(e => ({ ...e }));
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
