// ==========================================
// 📘 REGRAS NOVAS DA MESA PARA A SEXTA-FEIRA — lógica pura.
//
// A Sexta-Feira só conhece as mecânicas pelo texto que recebe. Este guia resume as regras recentes (as que ela não teria
// como deduzir das fichas) e é entregue pela ferramenta consultar_regras (core/sextaFeiraFerramentas.js), por tema.
// Mudou uma regra no código? Atualize o tema aqui (cada texto cita o módulo que manda nela).
// ==========================================
import { TEMAS_MECANICAS } from './regrasMecanicasSexta.js';
import { resumoDosPadroes } from './danoRaridade.js';

const TEMAS_BASE = [
    {
        id: 'energia',
        titulo: '⇄ Energia das Técnicas (Flexível x Fixa)',
        palavras: ['energia', 'flexivel', 'flexível', 'fixa', 'mana', 'aura', 'chakra', 'combustao', 'combustão', 'kekkei', 'custo', 'pagar', 'ki', 'nen', 'respiracao', 'respiração'],
        texto: 'Toda Técnica de elemento (Básicos, Avançados, Primordiais, Absolutos e as versões Verdadeiras) é FLEXÍVEL: quem conjura escolhe na hora se paga com Mana, Aura ou Chakra (no ⚙️ da técnica no Livro de Combate do Mapa, ou na aba Ataque). O chip mostra "⇄ Mana" (flexível, com a escolha atual). Kekkei Genkai e Kekkei Touta são FIXAS: pagam sempre a energia gravada (Chakra por padrão) e não dá para trocar; o chip mostra "🔒 Chakra". Astrais (Pontos Vitais/Mortais), Truques (Livre), Ciclo, Arcanas, Ki, Nen e Respiração seguem como sempre: pagam a energia gravada, que ainda dá para trocar no ⚙️ do Mapa ou na aba Ataque. Técnica antiga gravada fixa em Mana numa categoria flexível vira Flexível sozinha ao abrir o Grimório ou o Mapa, mantendo a mesma energia escolhida. Ao criar (propor_magia), técnica de elemento vai com energiaCombustao "flexivel" e Kekkei com mana, aura ou chakra. (core/energiaTecnica.js)',
    },
    {
        id: 'adaptacao',
        titulo: '♾️ Adaptação Infinita (regras do Mestre)',
        palavras: ['adaptacao', 'adaptação', 'infinita', 'resistencia', 'resistência', 'imunidade', 'imune', 'marcadores', 'analise', 'análise', 'acumulativo', 'continuo', 'contínuo', 'dano continuo', 'queimado', 'sangrando', 'envenenado', 'zenkai'],
        texto: 'Regras extras do capítulo Marcadores & Adaptação (página IV), que o Mestre liga uma a uma na ficha de quem tem uma Adaptação desse tipo. Valem só na luta e zeram quando ela acaba. 🛡️ Resistência/imunidade: cada golpe recebido conta para o elemento dele; ao chegar ao 1º número da categoria fica Resistente (50%), ao 2º fica Imune — Ataques básicos 2/4; Básicos Verdadeiros e armas avançadas 3/4; Avançados, Luz, Trevas e Éter 4/5; Avançados Verdadeiros, Infernal, Celestial e Caos 5/6; Destruição, Criação e Cosmos só Resistência com 6; Kekkei Genkai, Kekkei Touta e Condições 5/6 (condição: 5 vezes = vantagem para resistir, 6 = imune). 🎯 +8 de Acerto no começo de cada turno seu (acumula). 🧱 +8 de Resistência (CA) no começo do turno se tomou golpe desde o turno anterior. 💀 Ao cair a 0 de Vida: imune a tudo que os inimigos já usaram na luta. 🔥 Dano contínuo (Queimado, Sangrando, Envenenado...) dura só 2 turnos seus; depois sai e fica imune a ele. 🔍 Análise: gasta Ações até a dificuldade e o Mestre revela o melhor meio de vencer. Armas: golpe físico com arma de raridade Avançada conta na linha das armas avançadas (3/4); armas de raridade acima disso (Lendária, Espiritual, Fantasma Nobre, Mítica, Divina, Singular) não dão Resistência nem Imunidade por número de golpes, só entram na imunidade ao cair a 0 de Vida. (core/adaptacaoInfinita.js)',
    },
    {
        id: 'pagina4',
        titulo: '📖 Página IV: capítulos só para quem corresponde',
        palavras: ['pagina', 'página', 'capitulo', 'capítulo', 'classificacao', 'classificação', 'infinity', 'singularidade', 'poder', 'realidade', 'selos'],
        texto: 'Na página IV (Classificação), as partes Poder, Infinity e Singularidade aparecem para o jogador quando o Mestre/Co-Mestre marca o Selo daquela parte (o Mestre vê também as seladas). O capítulo de cada Vertente (Acumulativo = Marcadores & Adaptação, Elemental = Reator de Ressonância, Conceitual = Distorção Conceitual, Utilitário = Matriz Utilitária) vai para a parte que tem aquela Vertente; uma Vertente que nenhuma parte liberada usa só aparece, na parte comum, se estiver em uso (ex.: Marcadores & Adaptação com marcadores, Adaptação ou Zenkai ligados, golpes contados, regras da Adaptação Infinita ligadas, ou um item do Grimório da vertente Acumulativo). Manipulação de Realidade só para quem manipula ou tem Autoridade sobre a realidade (o Mestre marca nos Selos). (core/partesClassificacao.js)',
    },
    {
        id: 'vantagens',
        titulo: '🌊 Vantagens entre Elementos',
        palavras: ['vantagem', 'vantagens', 'fraqueza', 'elemento', 'elementos', 'ciclo', 'agua', 'água', 'fogo', 'vento', 'terra', 'raio', 'solar', 'gelo', 'natureza', 'vacuo', 'vácuo', 'luz', 'trevas', 'celestial', 'infernal', 'criacao', 'criação', 'destruicao', 'destruição', 'ether', 'éter', 'caos', 'cosmos'],
        texto: 'Um golpe causa mais (ou menos) dano em quem tem OUTRO elemento concentrado em si (Forma/Poder ligado, Modo Logia, arma imbuída, efeito "elemento no corpo", marca do Mestre) ou à sua volta (Zonas, auras, Expansões e a Cena contam sozinhas). Ciclos: Básicos Água > Fogo > Vento > Terra > Raio > Água; Avançados Solar > Gelo > Natureza > Solar. Verdadeiros seguem o mesmo ciclo, mas só um Verdadeiro leva vantagem sobre outro Verdadeiro. Vácuo usado antes leva vantagem sobre os Avançados. Energia é neutra (só vence na Reação). Entre si, Energia e Vácuo são SEMPRE neutros, inclusive na Reação. Luz x Trevas, Celestial x Infernal e Criação x Destruição: vantagem dos dois lados; Éter, Caos e Cosmos têm leve vantagem sobre o par do seu nível. Vida/Morte/Vazio, Kekkei Genkai e Kekkei Touta não interagem. Padrão do Mestre: elemento em si 50%, em volta 25%. Domínio: cada nível a mais de quem está em fraqueza tira 1/4 da interação (4 níveis anulam). Não é defesa: nenhum Tipo de Dano a atravessa, e Dano Verdadeiro a ignora. O Mestre liga, ajusta e marca pelo painel Vantagens Elementais. (core/vantagemElemental.js)',
    },
    {
        id: 'defesa',
        titulo: '🛡️ Defesa com elemento (Reação)',
        palavras: ['defesa', 'defender', 'reacao', 'reação', 'esquiva', 'bloqueio', 'cercar'],
        texto: 'Ao escolher Esquiva ou Bloqueio, o alvo vê o elemento do golpe e pode gastar a Reação para se cercar de um elemento que tem (Técnicas equipadas, o que está concentrado nele e os Domínios treinados). Só naquele golpe ele conta como esse elemento "em si", com as vantagens e desvantagens dele. A Energia usada assim vence os outros até os Avançados Verdadeiros, menos o Vácuo (neutros entre si); o Vácuo na Reação é neutro. Vida, Morte, Vazio, Vácuo e os Kekkei não protegem. A Reação volta se o golpe for cancelado ou desviado; dormindo ou incapacitado não reage. O elemento de uma Habilidade secreta não é revelado antes da escolha. (core/defesaElemental.js)',
    },
    {
        id: 'energias',
        titulo: '🔋 Vantagens entre energias',
        palavras: ['escudo', 'aura vence', 'mana vence', 'chakra vence', 'vantagem de energia', 'energias'],
        texto: 'Aura vence Mana, Mana vence Chakra e Chakra vence Aura: o golpe que GASTA a energia que vence a do alvo causa mais dano (padrão 25%, o Mestre muda no painel), a que perde causa menos, somado ao ajuste dos elementos. A energia do alvo é a do Escudo que ele declarou na aba Defesa (vale até o próximo turno dele) ou, sem Escudo, a dos Poderes ligados. As três juntas (Elemental inato, Poder Total), o Corpo e a energia desconhecida são neutros; o Domínio não entra. O aviso "Vantagem de energia" no Feed só aparece para o Mestre e para quem consegue distinguir as energias (efeito identificar_energia; se alguma está escondida, ver_energia_escondida). Se um jogador sem isso perguntar por que o dano mudou, não revele a energia. Com as Técnicas flexíveis, escolher com que energia pagar o golpe passa a ser tática. NÃO É SÓ DANO: os efeitos que o golpe deixa (estados negativos, dreno, enfraquecimento, cura reduzida, penalidades) entram 50% mais fortes e com 1 turno a mais quando a energia vence, e com metade da força quando perde (o que não tem número, como Imobilizado, dura metade, mínimo 1 turno). Se o efeito prejudica uma energia (condição da mesa que enfraquece golpes de Mana ou encarece a Mana, dreno de Chakra), a comparação é com ela, mesmo que o alvo não a use agora; senão, com a que o alvo usa. Não pede teste a mais e o Mestre muda os números no painel. Ex.: Circuito Elétrico com Aura prejudica muito mais os Circuitos Mágicos do alvo. (core/vantagemEnergia.js, core/efeitoEnergia.js)',
    },
    {
        id: 'conceito_energias',
        titulo: '🧬 O que é cada energia',
        palavras: ['alma', 'circuitos magicos', 'circuitos mágicos', 'pontos de chakra', 'celulas', 'células', 'origem das energias', 'o que e aura', 'o que é aura', 'o que e mana', 'o que é mana', 'o que e chakra', 'o que é chakra'],
        texto: 'AURA: vem da própria Alma/Espírito do indivíduo. MANA: vem da Mente, canalizada e transmitida pelos Circuitos Mágicos dentro do corpo de cada um. CHAKRA: energia natural presente em todos os lugares e, por consequência, em todos os seres; passa pelo corpo por pontos de Chakra que se conectam e a transmitem. CORPO: gerada pelo próprio corpo, direto das células; neutra contra as outras três. Ao descrever ou criar Técnicas, o que ataca os Circuitos Mágicos prejudica a Mana. Uma condição da mesa (Compêndio, só o Mestre cria) pode enfraquecer os golpes de uma energia e encarecer o gasto dela. (core/compendioBase.js, core/estadosDaMesa.js)',
    },
    {
        id: 'logia',
        titulo: '🌫️ Modo Logia',
        palavras: ['logia', 'virar o elemento', 'intangivel', 'intangível', 'corpo elemental', 'atravessa'],
        texto: 'Quem tem afinidade bastante com um elemento pode virar o próprio elemento. Quem libera é o MESTRE (não é por Domínio), por personagem e por elemento, no painel Vantagens Elementais; sem a liberação não vale. O dono liga e desliga, um elemento por vez. Ligado: ataques Físicos SEM energia não causam dano (atravessam o corpo), nem com Dano Verdadeiro ou Lacerante; a energia Corpo NÃO conta como energia aqui, então um golpe que gasta só Corpo também não acerta. Golpe com Mana, Aura, Chakra ou elemento acerta. O Domínio Simples de quem golpeia transforma essa imunidade em resistência. Fora isso, entre os golpes físicos sem energia só o Haki acertará (Técnica ligada à Aura, ainda por vir). O corpo conta como aquele elemento, com as vantagens e desvantagens dele. (core/modoLogia.js)',
    },
    {
        id: 'turnos',
        titulo: '🗺️ Ordem de turno e iniciativa no Mapa',
        palavras: ['turno', 'turnos', 'iniciativa', 'ordem', 'vez', 'npc', 'npcs', 'rodada', 'passar'],
        texto: 'A vez fica presa em quem está jogando mesmo se alguém entra, sai, empata na iniciativa ou o Mestre reordena; se quem está na vez sai, o próximo da fila começa o turno normalmente (não perde a vez). Empate de iniciativa desempata sempre do mesmo jeito (a ordem não fica pulando). O botão 🎲 NPCs (Mestre) rola de uma vez a iniciativa de todos os NPCs da cena que ainda não têm; a Gaveta pode já rolar ao colocar o NPC ("🎲 Já rola iniciativa"), e cópias nascem sem condições nem iniciativa herdadas. A lista mostra a posição, ⏭️ no próximo, 💀 em quem caiu e "Depois: X". NPC oculto aparece como "alguém" para os jogadores. (core/turnos.js, core/iniciativaRolagem.js)',
    },
    {
        id: 'dano_raridade',
        titulo: '🎲 Raridades e o padrão de cada uma',
        palavras: ['padrao', 'padrão', 'raridade', 'raridades', 'comum', 'rara', 'avancada', 'avançada', 'lendaria', 'lendária', 'longinus', 'espiritual', 'fantasma nobre'],
        texto: `Cada raridade de arma tem um dado de dano padrão: ${resumoDosPadroes()}. Ele já vem preenchido ao forjar no Arsenal, no Catálogo de Itens, na Forja, nas armas de NPC e nas criações da Sexta-Feira. Trocar a raridade troca o dado, a não ser que alguém tenha escolhido outro à mão. Arma que já existia não mudou. (core/danoRaridade.js)`,
    },
    {
        id: 'catalogo_itens',
        titulo: '🎒 Catálogo de Itens, Forja e troca',
        palavras: ['catalogo', 'catálogo', 'itens', 'item', 'loja', 'pedido', 'pedir', 'forja', 'forjar', 'metal', 'metais', 'material', 'materiais', 'pocao', 'poção', 'troca', 'trocar', 'taxa'],
        texto: 'Fica no Compêndio, abaixo do Grimório Supremo. 🎒 Catálogo: armas, explosivos, poções, comida, metais, materiais, munição, ferramentas, tecnologia e veículos genéricos; o jogador escolhe a raridade e a quantidade e manda um pedido, e o item cai na ficha quando o Mestre aprova (arma e armadura no Arsenal, o resto na Mochila). ⚒️ Forja: o jogador conta a ideia e separa materiais da mochila; o Mestre diz quanto gastou de cada um e como a peça ficou, e o app desconta e entrega na mesma hora. Se faltar material, nada é gasto. 🔄 Troca: um jogador oferece itens a outro e diz o que quer; o oferecido fica guardado até o outro aceitar, recusar ou o dono desistir. Também dá para trocar um material por outro na taxa que o Mestre definir. Item equipado não entra em troca.',
        textoMestre: 'Só o Mestre cria, edita, esconde e entrega itens, aprova pedidos, define as taxas e pode desfazer uma troca parada.',
    },
    {
        id: 'audio',
        titulo: '🎧 Microfone e fone',
        palavras: ['microfone', 'mic', 'fone', 'headset', 'saida', 'saída', 'audio', 'áudio', 'chamada', 'ouvir', 'som'],
        texto: 'Em ⚙️ Configurações > 🎧 Microfone e fone cada pessoa escolhe o microfone e a saída da chamada; fica salvo naquele aparelho (pelo id e pelo nome). "🔍 Mostrar meus aparelhos" libera os nomes; "🔔 Testar" toca um bipe no fone. A chamada da mesa já entra com essa escolha. A Sexta-Feira escuta pelo mesmo microfone quando a chave do Gemini está configurada; sem ela, usa o reconhecimento do navegador, que sempre ouve o microfone PADRÃO do sistema. A escolha vale por aparelho (o app do computador e o navegador guardam cada um a sua). Escolher a saída só funciona no Chrome/Edge. Se você não ouvir alguém: peça para conferir o microfone ali e recarregar (F5). (core/dispositivosAudio.js)',
    },
];

// As outras mecânicas (Expansão, Arremesso, Instinto, Fusão, Grimório...) ficam em core/regrasMecanicasSexta.js.
export const TEMAS_REGRAS = [...TEMAS_BASE, ...TEMAS_MECANICAS];

const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Os temas que batem com o pedido (pelo id, pelo título ou pelas palavras-chave). Sem tema: o índice.
// `isMestre`: só ele recebe a parte `textoMestre` do tema.
export function consultarRegrasDaMesa(tema, isMestre = false) {
    const pedido = semAcento(tema).trim();
    if (!pedido) {
        return { temas: TEMAS_REGRAS.map(t => ({ id: t.id, titulo: t.titulo })), dica: 'Chame de novo com tema = id ou uma palavra (ex.: "energia", "logia").' };
    }
    // Palavra inteira (ou frase-chave inteira) no pedido: "semana" não acha "mana", "dinamica" não acha "mic".
    const temPalavra = (texto, termo) => new RegExp(`(^|[^a-z0-9])${termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(texto);
    const achados = TEMAS_REGRAS.filter(t => t.id === pedido
        || (pedido.length >= 3 && temPalavra(semAcento(t.titulo), pedido))
        || t.palavras.some(p => temPalavra(pedido, semAcento(p))));
    if (!achados.length) {
        return { temas: TEMAS_REGRAS.map(t => ({ id: t.id, titulo: t.titulo })), aviso: `Nada sobre "${tema}" nas regras novas: veja a lista de temas, a lore (buscar_lore) ou o Compêndio (ler_aba "compendio").` };
    }
    return { regras: achados.map(t => ({ id: t.id, titulo: t.titulo, texto: isMestre && t.textoMestre ? `${t.texto} [Só o Mestre sabe] ${t.textoMestre}` : t.texto })) };
}
