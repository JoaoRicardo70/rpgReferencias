// 🎲 Atributos e perícias da aba Testes. Só a lista: este módulo não importa nada (a rolagem fica em core/testesFicha.js).
export const SAVES = [
    { id: 'forca', label: 'Força', attr: 'forca', cor: '#ff4d4d' },
    { id: 'destreza', label: 'Destreza', attr: 'destreza', cor: '#ffaa00' },
    { id: 'constituicao', label: 'Constituição', attr: 'constituicao', cor: '#ffcc00' },
    { id: 'stamina', label: 'Stamina', attr: 'stamina', cor: '#aaff00' },
    { id: 'sabedoria', label: 'Sabedoria', attr: 'sabedoria', cor: '#00ffcc' },
    { id: 'inteligencia', label: 'Inteligência', attr: 'inteligencia', cor: '#0088ff' },
    { id: 'energiaEsp', label: 'Energia Esp.', attr: 'energiaEsp', cor: '#cc00ff' },
    { id: 'carisma', label: 'Carisma', attr: 'carisma', cor: '#ff00ff' },
    // Poder e Vontade usam a MÉDIA das 4 energias (core/testesFicha.js > baseDoTeste).
    { id: 'poder', label: 'Poder', attr: 'mediaEnergias', cor: '#ff6600' },
    { id: 'vontade', label: 'Vontade', attr: 'mediaEnergias', cor: '#66aaff' }
];
export const SKILLS = [
    { id: 'acrobacia', label: 'Acrobacia', attr: 'destreza' },
    { id: 'adestrar', label: 'Adestrar Animal', attr: 'carisma' },
    { id: 'arcana', label: 'Arcana', attr: 'inteligencia' },
    { id: 'armamento', label: 'Armamento', attr: 'sabedoria' },
    { id: 'atletismo', label: 'Atletismo', attr: 'forca' },
    { id: 'atuacao', label: 'Atuação', attr: 'carisma' },
    { id: 'atualidades', label: 'Atualidades', attr: 'sabedoria' },
    { id: 'barganha', label: 'Barganha', attr: 'carisma' },
    { id: 'criacao', label: 'Criação', attr: 'sabedoria' },
    { id: 'diplomacia', label: 'Diplomacia', attr: 'carisma' },
    { id: 'furtividade', label: 'Furtividade', attr: 'destreza' },
    { id: 'geografia', label: 'Geografia', attr: 'sabedoria' },
    { id: 'historia', label: 'História', attr: 'sabedoria' },
    { id: 'intimida', label: 'Intimidação', attr: 'carisma' },
    { id: 'intuicao', label: 'Intuição', attr: 'sabedoria' },
    { id: 'linguas', label: 'Línguas', attr: 'sabedoria' },
    { id: 'medicina', label: 'Medicina', attr: 'sabedoria' },
    { id: 'natureza', label: 'Natureza', attr: 'stamina' },
    { id: 'ocultismo', label: 'Ocultismo', attr: 'energiaEsp' },
    { id: 'percepcao', label: 'Percepção', attr: 'sabedoria' },
    { id: 'pilot_barcos', label: 'Pilotagem (Barcos)', attr: 'destreza' },
    { id: 'pilot_carros', label: 'Pilotagem (Carros)', attr: 'destreza' },
    { id: 'pilot_aereo', label: 'Pilotagem (Helic/Aviões)', attr: 'destreza' },
    { id: 'pilot_motos', label: 'Pilotagem (Motos/Cavalos)', attr: 'destreza' },
    { id: 'prestidigitacao', label: 'Prestidigitação', attr: 'destreza' },
    { id: 'procurar', label: 'Procurar', attr: 'sabedoria' },
    { id: 'religiao', label: 'Religião', attr: 'sabedoria' },
    { id: 'sentir_motiv', label: 'Sentir Motivação', attr: 'energiaEsp' },
    { id: 'sobrevivencia', label: 'Sobrevivência', attr: 'sabedoria' },
    { id: 'tecnologia', label: 'Tecnologia', attr: 'sabedoria' },
    { id: 'topografia', label: 'Topografia', attr: 'sabedoria' },
    { id: 'trapacear', label: 'Trapacear', attr: 'carisma' },
    { id: 'voo', label: 'Voo', attr: 'destreza' }
];

export const ATRIBUTO_MEDIA_ENERGIAS = 'mediaEnergias';
export const rotuloDoAtributoDeTeste = (attr) => (attr === ATRIBUTO_MEDIA_ENERGIAS ? 'média das energias' : String(attr || ''));

const POR_ID = new Map([...SAVES, ...SKILLS].map(t => [t.id, t]));
export const testePorId = (id) => POR_ID.get(id);
export const ehTesteValido = (id) => typeof id === 'string' && POR_ID.has(id);
export const rotuloDoTeste = (id) => (POR_ID.get(id) || { label: String(id || '') }).label;
export const IDS_DE_TESTE = [...POR_ID.keys()];
