// ==========================================
// ⚔️ EA (Scathach Tilith) — versão Terra 0, LV20 do documento do Natsu, no formato do Relicário (lógica pura).
// O Mestre preenche a relíquia com um clique, mas SÓ o que está vazio: cântico, passivas, runas, Formas Base e Formas Verdadeiras.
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
];

const texto = (v) => String(v == null ? '' : v).trim();
const vazio = (v) => (Array.isArray(v) ? v.length === 0 : !texto(v));

// A relíquia é a EA? (pelo nome: "EA-Scathach Tilith", "EA", "Scathach Tilith"...)
export function ehAEA(reliquia) {
    const nome = texto(reliquia && reliquia.nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return /scathach/.test(nome) || /(^|[^a-z])ea([^a-z]|$)/.test(nome);
}

// Campos da relíquia ainda vazios que a EA LV20 tem para preencher: [{ campo, rotulo }].
export function oQueFaltaNaEA(reliquia) {
    const r = reliquia && typeof reliquia === 'object' ? reliquia : {};
    return CAMPOS_EA.filter(({ campo }) => vazio(r[campo]) && !vazio(EA_LV20[campo]));
}

// Preenche (mutável, dentro do Immer) só os campos vazios. Devolve os rótulos preenchidos.
export function preencherEA(reliquia, agora = Date.now()) {
    if (!reliquia || typeof reliquia !== 'object') return [];
    let id = Number(agora) || Date.now();
    const novoId = () => id++;
    const feitos = [];
    oQueFaltaNaEA(reliquia).forEach(({ campo, rotulo }) => {
        const valor = EA_LV20[campo];
        if (campo === 'cantico') reliquia.cantico = valor;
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
