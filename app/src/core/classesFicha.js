// ==========================================
// 🏷️ Classes da ficha (Saber, Archer...): a lista base e qual classe a ficha tem, com as substituições do Compêndio.
// Usado pela Ficha Definitiva (Marcados.jsx) e pelo retrato do cartão do 3D (components/shared/RetratoComMoldura.jsx).
// ==========================================

export const CLASSES_REGULARES_BASE = [ { id: 'saber', nome: 'Saber', icone: '⚔️', cor: '#0088ff' }, { id: 'archer', nome: 'Archer', icone: '🏹', cor: '#ff003c' }, { id: 'lancer', nome: 'Lancer', icone: '🗡️', cor: '#00ffcc' }, { id: 'rider', nome: 'Rider', icone: '🏇', cor: '#ff8800' }, { id: 'caster', nome: 'Caster', icone: '🧙‍♂️', cor: '#cc00ff' }, { id: 'assassin', nome: 'Assassin', icone: '🔪', cor: '#444444' }, { id: 'berserker', nome: 'Berserker', icone: '狂', cor: '#ff0000' } ];
export const CLASSES_EXTRA_BASE = [ { id: 'shielder', nome: 'Shielder', icone: '🛡️', cor: '#00ffff' }, { id: 'ruler', nome: 'Ruler', icone: '⚖️', cor: '#ffcc00' }, { id: 'avenger', nome: 'Avenger', icone: '⛓️', cor: '#880000' }, { id: 'alterego', nome: 'Alter Ego', icone: '🎭', cor: '#ff00ff' }, { id: 'foreigner', nome: 'Foreigner', icone: '🐙', cor: '#00ff88' }, { id: 'mooncancer', nome: 'Moon Cancer', icone: '🌕', cor: '#8888aa' }, { id: 'pretender', nome: 'Pretender', icone: '🤥', cor: '#ffaa00' }, { id: 'beast', nome: 'Beast', icone: '👹', cor: '#4a0000' }, { id: 'savior', nome: 'Savior', icone: '☀️', cor: '#ffffff' }, { id: 'desconhecido', nome: '?', icone: '👤', cor: '#666666' } ];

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
    const overrideMatch = Object.values(overrides).find(c => !c.deletado && c.nome && normalizar(c.nome) === nomeStr);
    if (overrideMatch) return overrideMatch;
    return todasClasses.find(c => normalizar(c.nome) === nomeStr) || null;
}
