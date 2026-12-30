// ==========================================
// 📚 COMPÊNDIO — dados base (lógica pura). As Classes, Condições, Elementos e Regras que vêm com o app; o que o Mestre edita
// fica em compendioOverrides nas fichas e é mesclado por cima (components/compendio/CompendioFormContext.jsx e
// mesclarCompendio abaixo, que a Sexta-Feira usa para ler a aba Lore do Mundo).
// ==========================================
import { ELEMENTOS_SISTEMA } from './elementos.js';
import { MECANICA_CLASSE, MECANICA_CLASSE_CANDIDATO, MECANICA_CLASSE_GRAND } from './classesMecanicas.js';
import { ESTADOS_NOVOS } from './estadosNovos.js';
import { iconeUrlPadraoDaClasse } from './classIcons';

export const CLASSES_REGULARES_BASE = [
    { id: 'saber', nome: 'Saber', icone: '⚔️', titulo: 'Cavaleiro da Espada', cor: '#0088ff', passiva: 'Resistência Mágica', desc: 'A classe mais equilibrada das sete. Especialistas no domínio de lâminas.', efeito: MECANICA_CLASSE.saber, efeitosMatematicos: [{ atributo: 'corpo', propriedade: 'mbase', valor: 0.5 }, { atributo: 'constituicao', propriedade: 'mbase', valor: 0.5 }] },
    { id: 'archer', nome: 'Archer', icone: '🏹', titulo: 'Cavaleiro do Arco', cor: '#ff003c', passiva: 'Ação Independente', desc: 'Especialistas em combate à distância e projéteis.', efeito: MECANICA_CLASSE.archer, efeitosMatematicos: [{ atributo: 'geral', propriedade: 'letalidade', valor: 20 }] },
    { id: 'lancer', nome: 'Lancer', icone: '🗡️', titulo: 'Cavaleiro da Lança', cor: '#00ffcc', passiva: 'Proteção contra Flechas', desc: 'Guerreiros velozes que empunham armas de haste.', efeito: MECANICA_CLASSE.lancer, efeitosMatematicos: [{ atributo: 'destreza', propriedade: 'mbase', valor: 0.5 }, { atributo: 'stamina', propriedade: 'mbase', valor: 0.5 }] },
    { id: 'rider', nome: 'Rider', icone: '🏇', titulo: 'Cavaleiro de Montaria', cor: '#ff8800', passiva: 'Montaria (Riding)', desc: 'Espíritos associados a grandes lendas de montarias.', efeito: MECANICA_CLASSE.rider, efeitosMatematicos: [{ atributo: 'geral', propriedade: 'bonus_evasiva', valor: 200 }] },
    { id: 'caster', nome: 'Caster', icone: '🧙‍♂️', titulo: 'Conjurador Magus', cor: '#cc00ff', passiva: 'Criação de Território', desc: 'Estudiosos dos mistérios mágicos e construtores de domínios.', efeito: MECANICA_CLASSE.caster, efeitosMatematicos: [{ atributo: 'inteligencia', propriedade: 'mbase', valor: 0.5 }, { atributo: 'sabedoria', propriedade: 'mbase', valor: 0.5 }, { atributo: 'mana', propriedade: 'mbase', valor: 0.5 }] },
    { id: 'assassin', nome: 'Assassin', icone: '🔪', titulo: 'Assassino Furtivo', cor: '#444444', passiva: 'Ocultação de Presença', desc: 'Mestres da furtividade e ataques críticos.', efeito: MECANICA_CLASSE.assassin, efeitosMatematicos: [{ atributo: 'geral', propriedade: 'criticonormal', valor: 1 }, { atributo: 'geral', propriedade: 'criticofatal', valor: 1 }] },
    { id: 'berserker', nome: 'Berserker', icone: '狂', titulo: 'O Guerreiro Insano', cor: '#ff0000', passiva: 'Mad Enhancement', desc: 'Heróis que sucumbiram à fúria ou à loucura.', efeito: MECANICA_CLASSE.berserker, efeitosMatematicos: [{ atributo: 'vida', propriedade: 'munico', valor: 1.5 }, { atributo: 'corpo', propriedade: 'munico', valor: 1.5 }] }
].map(c => ({ ...c, iconeUrl: iconeUrlPadraoDaClasse(c.id) }));

export const CLASSES_EXTRA_BASE = [
    { id: 'shielder', nome: 'Shielder', icone: '🛡️', titulo: 'O Escudo Protetor', cor: '#00ffff', passiva: 'Frente de Batalha', desc: 'Classe defensiva suprema.', efeito: 'Consegue transferir o dano de aliados para si mesmo e criar barreiras.', efeitosMatematicos: [{ atributo: 'constituicao', propriedade: 'mbase', valor: 1.0 }, { atributo: 'forca', propriedade: 'mbase', valor: 1.0 }, { atributo: 'geral', propriedade: 'bonus_resistencia', valor: 500 }] },
    { id: 'ruler', nome: 'Ruler', icone: '⚖️', titulo: 'O Árbitro Santo', cor: '#ffcc00', passiva: 'Resolução Divina', desc: 'Invocados para manter as regras do mundo.', efeito: MECANICA_CLASSE.ruler, efeitosMatematicos: [{ atributo: 'todos_status', propriedade: 'mbase', valor: 0.5 }] },
    { id: 'avenger', nome: 'Avenger', icone: '⛓️', titulo: 'O Vingador', cor: '#880000', passiva: 'Vingança Eterna', desc: 'Nascidos do ódio e traição.', efeito: MECANICA_CLASSE.avenger, efeitosMatematicos: [] },
    { id: 'alterego', nome: 'Alter Ego', icone: '🎭', titulo: 'O Fragmento de Ego', cor: '#ff00ff', passiva: 'Dualidade', desc: 'Fusão de múltiplos espíritos.', efeito: MECANICA_CLASSE.alterego, efeitosMatematicos: [{ atributo: 'carisma', propriedade: 'mbase', valor: 0.5 }, { atributo: 'energiaesp', propriedade: 'mbase', valor: 0.5 }] },
    { id: 'foreigner', nome: 'Foreigner', icone: '🐙', titulo: 'O Viajante do Abismo', cor: '#00ff88', passiva: 'Existência Fora do Domínio', desc: 'Conectados a entidades além do universo conhecido.', efeito: MECANICA_CLASSE.foreigner, efeitosMatematicos: [{ atributo: 'sabedoria', propriedade: 'mbase', valor: 1.0 }] },
    { id: 'mooncancer', nome: 'Moon Cancer', icone: '🌕', titulo: 'A Anomalia Digital', cor: '#8888aa', passiva: 'Erro de Sistema', desc: 'Capazes de corromper as próprias regras do combate.', efeito: MECANICA_CLASSE.mooncancer, efeitosMatematicos: [{ atributo: 'inteligencia', propriedade: 'mbase', valor: 1.0 }] },
    { id: 'pretender', nome: 'Pretender', icone: '🤥', titulo: 'O Falso Heroico', cor: '#ffaa00', passiva: 'Engano Perfeito', desc: 'Aqueles que assumem a identidade de outros.', efeito: MECANICA_CLASSE.pretender, efeitosMatematicos: [{ atributo: 'carisma', propriedade: 'mbase', valor: 0.5 }, { atributo: 'destreza', propriedade: 'mbase', valor: 0.5 }] },
    { id: 'beast', nome: 'Beast', icone: '👹', titulo: 'O Mal da Humanidade', cor: '#4a0000', passiva: 'Autoridade da Besta', desc: 'Os Males Originais da humanidade.', efeito: 'Possuem barras de HP massivas.', efeitosMatematicos: [{ atributo: 'pv', propriedade: 'munico', valor: 3.0 }, { atributo: 'pm', propriedade: 'munico', valor: 3.0 }, { atributo: 'dano', propriedade: 'mgeral', valor: 1.0 }] },
    { id: 'savior', nome: 'Savior', icone: '☀️', titulo: 'O Iluminado', cor: '#ffffff', passiva: 'Iluminação', desc: 'Seres messiânicos transcendentes.', efeito: 'Focam-se em curas monumentais.', efeitosMatematicos: [{ atributo: 'aura', propriedade: 'mbase', valor: 2.0 }, { atributo: 'chakra', propriedade: 'mbase', valor: 2.0 }] },
    { id: 'desconhecido', nome: '?', icone: '👤', titulo: 'Identidade Oculta', cor: '#666666', passiva: 'Névoa do Mistério', desc: 'A verdadeira linhagem, classe e intenções desta entidade estão completamente encobertas por sombras ou magia.', efeito: 'Oculta todas as mecânicas reais. Apenas o Mestre conhece a verdade por detrás do véu.', efeitosMatematicos: [] }
].map(c => ({ ...c, iconeUrl: iconeUrlPadraoDaClasse(c.id) }));

export const CONDICOES_BASE = [
    { id: 'envenenado', nome: 'Envenenado', icone: '🤢', cor: '#00ff00', desc: 'A cada acerto usando veneno, aumenta a eficácia do mesmo, seja dano, efeitos ou condições.' },
    { id: 'queimado', nome: 'Queimado', icone: '🔥', cor: '#ff4400', desc: '• 50% de corta cura por stack.\n• 8d4 de dano a mais por stack.\n• Aumento no custo de Energias para se defender.\n• A partir de X stacks fica Vulnerável.' },
    { id: 'sangrando', nome: 'Sangrando', icone: '🩸', cor: '#ff003c', desc: '• 50% de corta cura por stack.\n• 5d4 de dano a mais por stack.\n• Aumento no custo de Energias para se defender.\n• A cada X stacks aplica 1 nível de Exaustão.' },
    { id: 'imobilizado', nome: 'Imobilizado', icone: '⛓️', cor: '#888888', desc: '• 0 de movimento.\n• Desvantagem em testes que envolvem destreza/força.\n• O atacante tem vantagem no ataque.' },
    { id: 'incapacitado', nome: 'Incapacitado', icone: '☠️', cor: '#444444', desc: '• Perde todas as Formas.\n• Para acordar o alvo deve passar em um teste no turno dele ou ser ajudado.\n• Todos tem dupla vantagem para acertá-lo.' },
    { id: 'exausto', nome: 'Exausto', icone: '😮‍💨', cor: '#aaaaaa', desc: '1: Desvantagem em testes.\n2: O alvo fica Lento.\n3: Desvantagem em ataques.\n4: Cura cortada em 50%.\n5: O alvo fica Imobilizado.\n6: F (Incapacitado).' },
    { id: 'vulneravel', nome: 'Vulnerável', icone: '🛡️', cor: '#ffaa00', desc: '• Metade da Resistência.\n• Desvantagem em teste de Força.' },
    { id: 'amedrontado', nome: 'Amedrontado', icone: '👻', cor: '#8a2be2', desc: '• O alvo não ataca a fonte de medo.\n• Qualquer movimento que o alvo faça deve ser pra longe da fonte de medo.' },
    { id: 'enlouquecido', nome: 'Enlouquecido', icone: '🌀', cor: '#ff00ff', desc: 'A mente do alvo colapsou sob a pressão do paranormal.' },
    { id: 'criogenia', nome: 'Criogenia', icone: '❄️', cor: '#00ffff', desc: '• 50% de corta cura por stack.\n• 5d4 de dano a mais por stack.\n• O alvo fica Lento e depois de X stacks fica imobilizado.' },
    { id: 'necrosado', nome: 'Necrosado', icone: '💀', cor: '#222222', desc: 'O tecido celular do alvo está a apodrecer rapidamente.' },
    { id: 'lento', nome: 'Lento', icone: '🐢', cor: '#aadd00', desc: '• O alvo perde metade do movimento.\n• O alvo perde metade da Evasiva.\n• Desvantagem em teste de Destreza.' },
    { id: 'cegosurdo', nome: 'Cego/Surdo', icone: '🙈', cor: '#dddddd', desc: 'Perda de sentidos vitais. Desvantagens severas de perceção e acerto. No Mapa conta como Cego (tela escura); na call, como Surdo (só ouve o Mestre).' },
    { id: 'petrificado', nome: 'Petrificado', icone: '🗿', cor: '#555555', desc: 'Início: Lento -> Vulnerável -> Imobilizado -> Petrificado (Incapacitado).' },
    { id: 'charmado', nome: 'Charmado', icone: '💖', cor: '#ff66b2', desc: '• O alvo não ataca o ser que o Charmou.\n• O alvo defende o ser que o Charmou.' },
    { id: 'provocado', nome: 'Provocado', icone: '💢', cor: '#ff5500', desc: '• O alvo foca apenas no ser que lhe Provocou.' },
    ...ESTADOS_NOVOS.map(e => ({ id: e.id, nome: e.nome, icone: e.icone, cor: e.cor, desc: e.desc }))
];

export const ELEMENTOS_BASE_CLASSICOS = [
    { id: 'fisico', nome: 'Cinético (Físico)', icone: '⚔️', cor: '#cccccc', desc: 'O bom e velho soco na cara ou corte de lâmina.'},
    { id: 'fogo', nome: 'Fogo', icone: '🔥', cor: '#ff4444', desc: 'Dano térmico abrasador. Altamente destrutivo.'},
    { id: 'agua', nome: 'Água', icone: '💧', cor: '#0088ff', desc: 'Dano de impacto fluido e adaptável.'},
    { id: 'raio', nome: 'Relâmpago', icone: '⚡', cor: '#ffcc00', desc: 'Dano elétrico, veloz e incontrolável.'},
    { id: 'gelo', nome: 'Gelo', icone: '❄️', cor: '#00ffff', desc: 'Dano térmico congelante. Causa Criogenia.'},
    { id: 'luz', nome: 'Luz / Divino', icone: '☀️', cor: '#fffbd6', desc: 'Dano celestial absoluto.'},
    { id: 'trevas', nome: 'Trevas', icone: '🌑', cor: '#8800ff', desc: 'Dano corrompido, causa Necrose.'}
];

// Elementos do sistema (core/elementos.js) que ainda não têm texto próprio aqui entram com a descrição vazia.
export const ELEMENTOS_BASE = [
    ...ELEMENTOS_BASE_CLASSICOS,
    ...ELEMENTOS_SISTEMA.filter(e => !ELEMENTOS_BASE_CLASSICOS.some(c => c.id === e.id)).map(e => ({ id: e.id, nome: e.nome, icone: e.icone, cor: e.cor, desc: '' }))
];

export const REGRAS_BASE = [
    { id: 'limites', titulo: 'Limites Físicos', cor: '#00ffcc', desc: 'Nenhuma entidade mundana pode passar de 99 num status base sem ascender para Grand ou usar equipamentos lendários.' },
    { id: 'sobrecarga', titulo: 'Sobrecarga de Energia', cor: '#ffcc00', desc: 'Gastar mais da metade da reserva máxima de Mana ou Aura num único turno aplica 1 stack de Exaustão automaticamente no final do turno.' },
    { id: 'ataques_opor', titulo: 'Ataques Oportunos', cor: '#ff4444', desc: 'Atacar uma entidade com Exaustão Nível 2 (Imobilizado) garante vantagem dupla nos dados de acerto.' },
    { id: 'blindagem', titulo: 'Blindagem de Boss', cor: '#0088ff', desc: 'Ameaças marcadas como [Boss] ou [Beast] limpam 1 stack de todas as condições no início do seu turno naturalmente.' },
    { id: 'energia_aura', titulo: '🔥 Aura (Alma)', cor: '#ffcc00', desc: 'Energia vinda da própria Alma/Espírito do indivíduo. Vence a Mana e perde para o Chakra.' },
    { id: 'energia_mana', titulo: '🔷 Mana (Mente)', cor: '#0088ff', desc: 'Energia vinda da Mente do indivíduo, canalizada e transmitida pelos Circuitos Mágicos dentro do corpo de cada um. Prejudicar os Circuitos dificulta as Magias e tudo que usa Mana. Vence o Chakra e perde para a Aura.' },
    { id: 'energia_chakra', titulo: '🌿 Chakra (Natureza)', cor: '#00ffcc', desc: 'Energia natural presente em todos os lugares e, por consequência, em todos os seres. Passa pelo corpo por pontos de Chakra que se conectam e a transmitem. Vence a Aura e perde para a Mana.' },
    { id: 'energia_corpo', titulo: '🧬 Corpo (Células)', cor: '#ff4444', desc: 'Energia gerada pelo próprio Corpo do indivíduo, diretamente das células. Neutra contra as outras três.' },
    { id: 'energia_vantagem', titulo: '🔋 Vantagem entre Energias', cor: '#ff00ff', desc: 'Aura > Mana > Chakra > Aura. Não é só dano: a energia que vence também deixa os efeitos (estados, drenos, enfraquecimentos) mais fortes e duradouros, e a que perde os deixa mais fracos. Se o efeito prejudica uma energia, é ela que conta; senão, conta a que o alvo está usando.' }
];


export const SECOES_COMPENDIO = ['classes', 'grands', 'condicoes', 'elementos', 'regras'];

// Junta os compendioOverrides de todas as fichas (a minha por último, como na aba) por seção.
export function overridesDoCompendio(personagens, minhaFicha) {
    const globais = { classes: {}, grands: {}, condicoes: {}, elementos: {}, regras: {} };
    const juntar = (ov) => {
        if (!ov || typeof ov !== 'object') return;
        SECOES_COMPENDIO.forEach((sec) => { if (ov[sec] && typeof ov[sec] === 'object') Object.assign(globais[sec], ov[sec]); });
    };
    Object.values(personagens || {}).forEach(p => juntar(p && p.compendioOverrides));
    juntar(minhaFicha && minhaFicha.compendioOverrides);
    return globais;
}

// O efeito das Classes com mecânica em código vem SEMPRE do código (o mesmo de comTextosDeCodigo no CompendioFormContext).
export function comTextoDeCodigo(c) {
    if (!c || !MECANICA_CLASSE[c.id]) return c;
    const candidato = MECANICA_CLASSE_CANDIDATO[c.id] !== MECANICA_CLASSE[c.id] ? MECANICA_CLASSE_CANDIDATO[c.id] : '';
    const grand = MECANICA_CLASSE_GRAND[c.id] !== MECANICA_CLASSE[c.id] ? MECANICA_CLASSE_GRAND[c.id] : '';
    return { ...c, efeito: MECANICA_CLASSE[c.id], efeitoCandidato: candidato, efeitoGrand: grand, mecanicaEmCodigo: true };
}

// Lista base + overrides (apagados somem; editados por cima; novos entram), igual à aba.
export function mesclarCompendio(base, overridesSecao) {
    const mapa = {};
    (base || []).forEach((item) => { mapa[item.id] = { ...item }; });
    Object.keys(overridesSecao || {}).forEach((k) => {
        const ov = overridesSecao[k];
        if (!ov || typeof ov !== 'object') return;
        if (ov.deletado) { delete mapa[k]; return; }
        mapa[k] = mapa[k] ? { ...mapa[k], ...ov } : { ...ov, id: ov.id || k };
    });
    return Object.values(mapa);
}
