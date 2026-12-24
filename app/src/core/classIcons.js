// src/core/classIcons.js

// 🔥 DEFINIÇÃO DOS SÍMBOLOS MÍSTICOS DAS CLASSES REGULARES 🔥
export const CLASSES_REGULARES_ICONS = {
    saber: '⚔️',
    archer: '🏹',
    lancer: '🗡️',
    rider: '🏇',
    caster: '🧙‍♂️',
    assassin: '🔪',
    berserker: '狂'
};

// 🔥 DEFINIÇÃO DOS SÍMBOLOS MÍSTICOS DAS CLASSES EXTRA 🔥
export const CLASSES_EXTRA_ICONS = {
    shielder: '🛡️',
    ruler: '⚖️',
    avenger: '⛓️',
    alterego: '🎭',
    foreigner: '🐙',
    mooncancer: '🌕',
    pretender: '🤥',
    beast: '👹',
    savior: '☀️'
};

// 🔥 FUNÇÃO AUXILIAR PARA PEGAR O ÍCONE DA CLASSE 🔥
export function getClassIconById(classId) {
    if (!classId) return '';
    const idClean = String(classId).toLowerCase().trim();
    
    // Tenta nas regulares
    if (CLASSES_REGULARES_ICONS[idClean]) return CLASSES_REGULARES_ICONS[idClean];
    
    // Tenta nas extra
    if (CLASSES_EXTRA_ICONS[idClean]) return CLASSES_EXTRA_ICONS[idClean];
    
    return ''; // Mundano / Nenhuma
}
// ==========================================
// 🖼️ ARQUIVOS QUE VÊM COM O SITE (app/public): o ícone de cada classe e as molduras prontas do retrato.
// Ficam no próprio site (não na ficha), então não pesam no Firebase e valem em todas as mesas. O que o Mestre
// trocar no Compêndio continua valendo por cima.
// ==========================================
const BASE_SITE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';

const CLASSES_COM_ICONE_NO_SITE = [
    'saber', 'archer', 'lancer', 'rider', 'caster', 'assassin', 'berserker',
    'shielder', 'ruler', 'avenger', 'alterego', 'foreigner', 'mooncancer', 'pretender', 'beast', 'savior'
];

// Endereço do ícone da classe que vem com o site ('' se a classe não tem um, ex.: "?" ou uma classe criada no Compêndio).
export function iconeUrlPadraoDaClasse(classId) {
    if (!classId) return '';
    const id = String(classId).toLowerCase().replace(/[^a-z0-9]/g, '');
    return CLASSES_COM_ICONE_NO_SITE.includes(id) ? `${BASE_SITE}classes/${id}.webp` : '';
}

// Molduras prontas para o retrato (Ficha Definitiva > Estilo): PNG/WEBP com a janela do meio transparente.
export const MOLDURAS_DO_SITE = [
    { id: 'carta-prata', nome: 'Carta (prata)', url: `${BASE_SITE}molduras/carta-prata.webp` },
];
