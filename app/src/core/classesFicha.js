// ==========================================
// 🏷️ Classes da ficha (Saber, Archer...): a lista base e qual classe a ficha tem, com as substituições do Compêndio.
// Usado pela Ficha Definitiva (Marcados.jsx) e pelo retrato do cartão do 3D (components/shared/RetratoComMoldura.jsx).
// ==========================================
import { iconeUrlPadraoDaClasse } from './classIcons';

const comIconeDoSite = (c) => ({ ...c, iconeUrl: iconeUrlPadraoDaClasse(c.id) });

export const CLASSES_REGULARES_BASE = [ { id: 'saber', nome: 'Saber', icone: '⚔️', cor: '#0088ff' }, { id: 'archer', nome: 'Archer', icone: '🏹', cor: '#ff003c' }, { id: 'lancer', nome: 'Lancer', icone: '🗡️', cor: '#00ffcc' }, { id: 'rider', nome: 'Rider', icone: '🏇', cor: '#ff8800' }, { id: 'caster', nome: 'Caster', icone: '🧙‍♂️', cor: '#cc00ff' }, { id: 'assassin', nome: 'Assassin', icone: '🔪', cor: '#444444' }, { id: 'berserker', nome: 'Berserker', icone: '狂', cor: '#ff0000' } ].map(comIconeDoSite);
export const CLASSES_EXTRA_BASE = [ { id: 'shielder', nome: 'Shielder', icone: '🛡️', cor: '#00ffff' }, { id: 'ruler', nome: 'Ruler', icone: '⚖️', cor: '#ffcc00' }, { id: 'avenger', nome: 'Avenger', icone: '⛓️', cor: '#880000' }, { id: 'alterego', nome: 'Alter Ego', icone: '🎭', cor: '#ff00ff' }, { id: 'foreigner', nome: 'Foreigner', icone: '🐙', cor: '#00ff88' }, { id: 'mooncancer', nome: 'Moon Cancer', icone: '🌕', cor: '#8888aa' }, { id: 'pretender', nome: 'Pretender', icone: '🤥', cor: '#ffaa00' }, { id: 'beast', nome: 'Beast', icone: '👹', cor: '#4a0000' }, { id: 'savior', nome: 'Savior', icone: '☀️', cor: '#ffffff' }, { id: 'desconhecido', nome: '?', icone: '👤', cor: '#666666' } ].map(comIconeDoSite);

// A classe da ficha (bio.classe) pelo nome: as substituições do Compêndio valem pra mesa toda (o ícone que o Mestre
// subiu aparece na ficha de todos); as da própria ficha vencem. null sem classe.
export function classeDaFicha(ficha, classesGlobais) {
    const nomeClasse = ficha?.bio?.classe;
    if (!nomeClasse) return null;
    const normalizar = (txt) => String(txt).replace(/[^a-z0-9]/gi, '').toLowerCase();
    const nomeStr = normalizar(nomeClasse);
    const todasClasses = [...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE];
    // As substituições do Compêndio valem pra mesa toda (o ícone que o Mestre subiu aparece na ficha de todos); as da própria ficha vencem.
    const overrides = { ...(classesGlobais || {}), ...(ficha?.compendioOverrides?.classes || {}) };
    const base = todasClasses.find(c => normalizar(c.nome) === nomeStr || c.id === nomeStr) || null;
    // A ficha guarda o id da classe (bio.classe = 'saber'): a edição do Compêndio é achada pela chave (mesmo que o Mestre
    // tenha renomeado a classe) e, para classes antigas/criadas no Compêndio, pelo nome.
    const porChave = [nomeStr, base && base.id].map(k => k && overrides[k]).find(c => c && !c.deletado);
    const overrideMatch = porChave || Object.values(overrides).find(c => !c.deletado && c.nome && normalizar(c.nome) === nomeStr);
    if (!overrideMatch) return base;
    if (!base) return overrideMatch;
    // A classe padrão editada no Compêndio: o que a mesa mudou vence, mas sem ícone próprio fica o ícone do site.
    return { ...base, ...overrideMatch, iconeUrl: overrideMatch.iconeUrl || base.iconeUrl };
}
