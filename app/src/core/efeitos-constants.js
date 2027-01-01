// Constantes compartilhadas entre PoderesPanel, ArsenalPanel e FormasEditor
export const ATRIBUTOS_AGRUPADOS = [
    {
        label: 'STATUS BASE',
        options: ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao']
    },
    {
        label: 'VITAIS & ENERGIAS',
        options: ['vida', 'mana', 'aura', 'chakra', 'corpo']
    },
    // ACERTO + BASE: soma ao Acerto de quem ataca (entra na redução junto com o atributo, core/engine.js > calcularAcerto).
    {
        label: 'COMBATE',
        options: ['dano', 'acerto']
    },
    // 🎲 Rolagens e Crítico (core/efeitosCondicionais.js, core/critico.js): use a propriedade BASE.
    //   vantagem / desvantagem — +N dados de vantagem/desvantagem (escopo: ataque, teste ou teste:<perícia/atributo>)
    //   piso_d20 — o d20 nunca vale menos que N ("7 ou menos vale 8" = 8); escopo como acima (padrão: testes)
    //   iniciativa — bônus da rolagem de Iniciativa (1d20 + este bônus, mais nada)
    //   margem_critico / margem_critico_fatal — o Crítico / o Crítico Fatal começa em N (vale o menor N)
    //   critico_automatico / critico_fatal_automatico — todo acerto vira Crítico / Crítico Fatal (use com 'quando')
    //   mult_critico / mult_critico_fatal — SOMA N ao multiplicador do Crítico (x2) / do Crítico Fatal (x4); aceita fração, 0 a 100
    //   acerto_automatico — o golpe conta como acerto sem comparar com a defesa do alvo (valor 1; aceita 'quando')
    //   desvantagem_atacante — quem ataca o dono do efeito rola com N dados de desvantagem a mais (2 = dupla desvantagem)
    //   instinto_superior — quem ataca o dono rola com N desvantagens, a não ser que tenha o dobro do Poder, também tenha o Instinto ou o engane
    //   engana_instinto — valor 1 = o Instinto Superior e o "não pode ser surpreendido" do alvo não valem contra o dono. core/instintoSuperior.js
    //   instinto_incapacitado — valor 1 = o Instinto age mesmo com o dono Imobilizado ou Incapacitado (raríssimo)
    //   sistema_nervoso — 1 a 3 = quantos Nervos cada inimigo pode ter; precisa do Instinto Superior ligado junto. core/sistemaNervoso.js
    //   sistema_nervoso_livre — valor 1 = sem limite de Nervos por rodada e com vários inimigos ligados ao mesmo tempo
    //   sem_nervos — valor 1 = o corpo não tem nervos (golem, espírito...): não pode ser ligado
    //   nervos_sem_controle — valor 1 = copiou a Forma sem o controle: não cria Nervos e se fere a cada turno
    //   vantagem_garantida — +N dados de vantagem que NENHUMA desvantagem cancela (escopo como a vantagem). core/vantagemGarantida.js
    //   desvantagem_resistencia_inimigos — numa Expansão de Domínio aberta: inimigos dentro rolam testes de resistência com N
    //   desvantagens (efeito ativo da Expansão). core/expansaoPenalidades.js
    //   imune_surpresa — valor maior que 0 = não pode ficar Surpreso (golpes não aplicam; marcar à mão pede confirmação) e quem o ataca
    //   escondido ou invisível não ganha a Vantagem da surpresa
    {
        label: '🎲 ROLAGENS E CRÍTICO',
        options: ['vantagem', 'desvantagem', 'piso_d20', 'iniciativa', 'margem_critico', 'margem_critico_fatal', 'critico_automatico', 'critico_fatal_automatico', 'mult_critico', 'mult_critico_fatal', 'acerto_automatico', 'vantagem_garantida', 'desvantagem_resistencia_inimigos', 'desvantagem_atacante', 'instinto_superior', 'engana_instinto', 'instinto_incapacitado', 'imune_surpresa', 'sistema_nervoso', 'sistema_nervoso_livre', 'sem_nervos', 'nervos_sem_controle']
    },
    // 🛡️ Estados (core/efeitosCondicionais.js, core/estadosGolpe.js): propriedade BASE, valor 1, e o ESCOPO é o estado (ou 'todos').
    //   imune_estado — não recebe o estado de golpe/marcação ("imune a Queimado")
    //   resiste_estado — vantagem no teste para resistir ao estado
    {
        label: '🛡️ IMUNIDADE A ESTADOS',
        options: ['imune_estado', 'resiste_estado']
    },
    // 🎲 Dado de dano (core/danoDados.js, core/efeitosCondicionais.js > dadosBonusDeDano): propriedade BASE; o valor é um DADO escrito "NdM" (ex.: 20d6),
    // somado ao dano ROLADO do golpe do portador (e multiplicado pelo crítico como os demais dados). Aceita "quando". Multiplicadores não o tocam.
    {
        label: '🎲 DADO DE DANO',
        options: ['dano_dados']
    },
    // 👣 Movimento (core/movimentoInfo.js): INFORMATIVO (mostrado na ficha e no Mapa; o Mapa não limita o deslocamento). Propriedade BASE.
    //   movimento — bônus de deslocamento em QUADRADOS (+2, +10...); aceita 'quando'.
    //   velocidade_zero — valor maior que 0 = a velocidade (deslocamento) do portador é 0 enquanto o efeito valer.
    //   movimento_km — bônus de deslocamento em QUILÔMETROS (viagem, fora do grid: "+5 km de movimentação").
    {
        label: '👣 MOVIMENTO (informativo)',
        options: ['movimento', 'velocidade_zero', 'movimento_km']
    },
    // 🛡️ Defesa (propriedade BASE): ca soma o mesmo valor à Evasiva E à Resistência (core/efeitosCondicionais.js > contaPara).
    {
        label: 'DEFESA (CA = Evasiva + Resistência)',
        options: ['ca', 'evasiva', 'resistencia']
    },
    // 🔆 Amplificar (core/amplificar.js, propriedade BASE): multiplica por N os efeitos numéricos de OUTRAS técnicas da ficha.
    //   O escopo diz quais: 'pasta:<pasta>', 'poder:<nome exato>' ou 'nome:<começo do nome>' (sem acento/maiúscula).
    //   amplificar — todos os efeitos numéricos (multiplicadores e bônus); amplificar_status — só Status, Vida, energias e Poder direto.
    {
        label: 'ESPECIAIS (GLOBAIS)',
        options: ['todos_status', 'todas_energias', 'geral', 'especial']
    },
    // 🛡️ Redução de Dano (core/reducaoDano.js): use a propriedade BASE; o valor é a % de redução
    // (20 = -20% do dano; 100 = imune). Cada redução é aplicada em sequência, uma de cada vez.
    //   reducao_dano_fixa — nega N pontos de cada golpe, depois das porcentagens.
    //   converter_elemento (valor 1) — o golpe elemental recebido conta como o elemento do escopo na defesa. core/converterElemento.js
    // O escopo (opcional, core/alvoDano.js) diz contra qual dano vale: um elemento, uma categoria inteira, um Tipo de Dano...
    {
        label: '🛡️ REDUÇÃO DE DANO',
        options: ['reducao_dano', 'reducao_dano_fixa', 'converter_elemento']
    },
    // 🗡️ Táticas (propriedade BASE):
    //   evasao — num golpe em ÁREA, quem escolheu Esquiva e foi atingido perde só o resto do dano; o valor é a % que some (50 = metade). core/evasao.js
    //   poder_do_golpe — % que o Poder ganha só no golpe, na Disputa de Poder; use com o Quando (golpe de Aura, corpo a corpo...). core/poderDoGolpe.js
    //   golpe_repetido — quem repete contra o portador um golpe que já tentou rola com N desvantagens. core/golpeRepetido.js
    //   ignora_contrato (valor 1) — suspende o contrato da Arma Espiritual. core/contratoArma.js
    //   imbuir_arma — % dos dados da Técnica elemental usada que fica na arma; imbuir_arma_turnos = por quantos turnos. core/imbuirArma.js
    //   ajudar_bonus — Ajudar um aliado custa Ação Bônus; o valor é o alcance em quadrados (6 = 9 m). core/ajudar.js
    {
        label: '🗡️ TÁTICAS (Evasão e Poder do golpe em %, Ajudar em quadrados)',
        options: ['evasao', 'ajudar_bonus', 'poder_do_golpe', 'golpe_repetido', 'ignora_contrato', 'imbuir_arma', 'imbuir_arma_turnos']
    },
    // 🥷 Perícias e ocultação (propriedade BASE):
    //   expertise — nível de proficiência nos testes do escopo: 1 = proficiente, 2 = expertise. core/testesFicha.js
    //   dificil_de_detectar — quem rola Percepção contra o portador tem N desvantagens. core/deteccao.js
    //   esconder_<energia> (valor 1) — quem identifica o golpe não vê essa energia; ver_energia_escondida (valor 1) vê. core/energiaEscondida.js
    //   desviar_projetil — atingido à distância, rola Destreza contra o valor e, se passar, o golpe erra. core/desviarProjetil.js
    //   imune_sneak (valor 1) — o Sneak Attack não vale contra o portador. core/efeitosCondicionais.js
    {
        label: '🥷 PERÍCIAS E OCULTAÇÃO',
        options: ['expertise', 'dificil_de_detectar', 'esconder_mana', 'esconder_aura', 'esconder_chakra', 'esconder_corpo', 'ver_energia_escondida', 'desviar_projetil', 'imune_sneak']
    },
    // ☕ Recuperação (propriedade BASE): descanso_curto — % do máximo que um descanso curto devolve (core/descansoCurto.js);
    //   converter_energia — % que chega ao passar uma energia para outra (core/converterEnergia.js).
    {
        label: '☕ RECUPERAÇÃO (Descanso curto e Converter energia, em %)',
        options: ['descanso_curto', 'converter_energia']
    },
    // 🧬 Adaptação por tipo de ataque (core/adaptacaoTipo.js, propriedade BASE): cada golpe recebido na luta dá N% de resistência contra os
    // próximos golpes do mesmo tipo (elemento ou Tipo de Dano); o teto é até onde ela chega (sem ele, 50; 100 = imune).
    {
        label: '🧬 ADAPTAÇÃO POR TIPO DE ATAQUE (% por golpe, teto em %)',
        options: ['adaptacao_tipo', 'adaptacao_tipo_teto']
    },
    // ⚡ Ações de Turno (core/acoes.js): use a propriedade BASE; o valor é quantas a mais. Ganhar AÇÃO
    // também dá +1 Ação Bônus e +1 Reação; Bônus e Reação não dão Ação. Teto de 5 de cada.
    {
        label: '⚡ AÇÕES DE TURNO',
        options: ['acao_padrao', 'acao_bonus', 'acao_reacao']
    },
    // 👁️ Percepção/Ocultação de Poder (core/percepcaoPoder.js): use a propriedade BASE; o valor é em
    // pontos. PERCEPCAO_PODER estreita a estimativa do Poder dos outros; OCULTACAO_PODER libera ao
    // dono esconder o próprio Poder (o Assassino já nasce com 100).
    {
        label: '👁️ PERCEPÇÃO DE PODER',
        options: ['percepcao_poder', 'ocultacao_poder']
    },
    // 🌀 Detecção de Ilusões (core/ilusoes.js): propriedade BASE; o valor é o NÍVEL da detecção (1 a 10).
    //   detectar_ilusao — percebe na hora que algo está errado (estilo Instinto Superior)
    //   detectar_ilusao_dano — percebe depois de levar Dano (estilo Instinto Bestial)
    //   concentrar_bonus / concentrar_livre — valor 1: Concentrar os sentidos custa Ação Bônus / Ação Livre. core/concentrar.js
    // Efeito ativo só vale com a técnica ligada; com Maestria 100% vale sempre.
    {
        label: '🌀 DETECÇÃO DE ILUSÕES',
        options: ['detectar_ilusao', 'detectar_ilusao_dano', 'concentrar_bonus', 'concentrar_livre']
    },
    // 🕶️ Percepção sem visão (core/percepcaoCega.js): propriedade BASE; o que o personagem ainda percebe no Mapa quando está Cego.
    //   sentir_presenca — alcance em casas: sente quem está Escondido ou Invisível (core/sentirPresenca.js)
    //   perceber_sem_visao — 1 = vultos (onde há alguém) · 2 = distingue quem é quem
    {
        label: '🕶️ PERCEPÇÃO SEM VISÃO',
        options: ['perceber_sem_visao', 'sentir_presenca']
    }
];

// ⚡ Poder Direto multiplica o Poder Calculado do Scouter sem passar por Status/Energia (core/poder.js >
// getPoderDiretoMultiplier: Poderes, Pactos, Itens equipados e Formas). Fica FORA de ATRIBUTOS_AGRUPADOS
// porque Combos/Suporte validam buffs contra essa lista e lá ele não faria nada.
export const GRUPO_PODER_DIRETO = {
    label: '⚡ POTÊNCIA DO SCOUTER',
    options: ['poder_direto']
};
// Lista dos lugares onde o Poder Direto funciona (Itens do Arsenal e Formas Místicas).
export const ATRIBUTOS_AGRUPADOS_ITEM = [...ATRIBUTOS_AGRUPADOS, GRUPO_PODER_DIRETO];

// Os efeitos imune_estado/resiste_estado precisam do campo de escopo (qual estado), que só o editor de Poderes tem
// (components/shared/CondicaoDoEfeito.jsx). Os outros editores usam estas listas, sem o grupo de estados.
export const GRUPO_ESTADOS_LABEL = '🛡️ IMUNIDADE A ESTADOS';
export const ATRIBUTOS_AGRUPADOS_SEM_ESTADO = ATRIBUTOS_AGRUPADOS.filter(g => g.label !== GRUPO_ESTADOS_LABEL);
// 🌪️ dominio_elemental (propriedade BASE): quantos níveis o Domínio do elemento do escopo sobe enquanto o efeito vale, até 10
// (core/dominioDosEfeitos.js). Fica FORA de ATRIBUTOS_AGRUPADOS: buffs, Pactos, Combos e Entropia não guardam o elemento.
export const GRUPO_DOMINIO_ELEMENTAL = { label: '🌪️ DOMÍNIO DE UM ELEMENTO (em níveis)', options: ['dominio_elemental'] };
// 🌊 elemento_no_corpo (BASE, escopo = elemento): enquanto vale, o portador está envolto nele e sofre as vantagens e desvantagens
// (core/vantagemElemental.js). Valor 1 = o elemento normal; 2 = a versão Verdadeira. Fora de ATRIBUTOS_AGRUPADOS pelo mesmo motivo.
export const GRUPO_ELEMENTO_NO_CORPO = { label: '🌊 ELEMENTO NO CORPO (1 = normal, 2 = Verdadeiro)', options: ['elemento_no_corpo'] };
export const ATRIBUTOS_AGRUPADOS_ITEM_SEM_ESTADO = [...ATRIBUTOS_AGRUPADOS_SEM_ESTADO, GRUPO_DOMINIO_ELEMENTAL, GRUPO_ELEMENTO_NO_CORPO, GRUPO_PODER_DIRETO];

// cura_percentual: % somada direto na cura que o portador recebe (+50 = +50%; +300 = x4; +3100 = x32). core/curaPercentual.js.
// O antigo efetividade_cura (fração: 0,5 = +50%) continua valendo, mas sai da lista: ao editar ele vira cura_percentual.
export const PROPRIEDADE_OPTIONS = [
    'base', 'mbase', 'mgeral', 'mformas', 'mabs', 'munico', 'furia_berserker', 'reducaocusto', 'regeneracao', 'elemento_inato', 'bonus_acerto', 'cura_percentual'
];

// ↩️ Reações (core/reacoes.js): a capacidade de reagir é um EFEITO da técnica, ao lado dos demais (Poder Direto, passivas...).
// O ATRIBUTO diz QUANDO a Reação pode ser usada e a PROPRIEDADE diz O QUE ela faz; o valor é a % (reduzir_dano) ou o +N (aumentar_ca).
// 🔆 Amplificar (core/amplificar.js, propriedade BASE): multiplica por N os efeitos numéricos de OUTRAS técnicas da ficha.
//   O escopo diz quais: 'pasta:<pasta>', 'poder:<nome exato>' ou 'nome:<começo do nome>' (sem acento/maiúscula).
//   amplificar — todos os efeitos numéricos (multiplicadores e bônus); amplificar_status — só Status, Vida, energias e Poder direto.
//   Na mesma técnica vale o MAIOR amplificador que a atinge (não multiplicam entre si). Fora da lista comum de propósito:
//   só vale escrito direto no efeito de um Poder do Grimório (ativo ou passivo), então só o editor do Grimório o oferece.
export const GRUPO_AMPLIFICAR = {
    label: '🔆 AMPLIFICAR OUTRAS TÉCNICAS',
    options: ['amplificar', 'amplificar_status']
};
export const GRUPO_REACOES = {
    label: '↩️ REAÇÕES (quando usar)',
    options: ['reacao_errou', 'reacao_acertou', 'reacao_sempre', 'reacao_aliado']
};
// 🔍 Identificação (core/identificacao.js): perceber o tipo do ataque recebido (Físico/Energético/Elemento) e/ou a Energia gasta nele.
export const GRUPO_IDENTIFICACAO = {
    label: '🔍 IDENTIFICAÇÃO (em combate)',
    options: ['identificar_tipo_ataque', 'identificar_energia']
};
export const PROPRIEDADES_REACAO = ['contra_ataque', 'atacar_atacante', 'atacar_ataque', 'reduzir_dano', 'aumentar_ca', 'rerolar_ataque', 'redirecionar', 'contra_cancelar', 'contra_cancelar_livre'];

// Atributos que só fazem sentido com a propriedade BASE (o valor é a quantidade/porcentagem).
const SO_BASE = new Set(['ca', 'vantagem_garantida', 'desvantagem_resistencia_inimigos', 'movimento_km', 'amplificar', 'amplificar_status', 'sistema_nervoso', 'sistema_nervoso_livre', 'sem_nervos', 'nervos_sem_controle', 'instinto_superior', 'engana_instinto', 'instinto_incapacitado', 'concentrar_bonus', 'concentrar_livre', 'sentir_presenca', 'ignora_contrato', 'converter_elemento', 'dominio_elemental', 'elemento_no_corpo', 'imbuir_arma', 'imbuir_arma_turnos', 'expertise', 'dificil_de_detectar', 'esconder_mana', 'esconder_aura', 'esconder_chakra', 'esconder_corpo', 'ver_energia_escondida', 'desviar_projetil', 'imune_sneak', 'descanso_curto', 'converter_energia', 'poder_do_golpe', 'golpe_repetido', 'adaptacao_tipo', 'adaptacao_tipo_teto', 'acerto', 'imune_surpresa', 'imune_estado', 'resiste_estado', 'vantagem', 'desvantagem', 'piso_d20', 'iniciativa', 'margem_critico', 'margem_critico_fatal', 'critico_automatico', 'critico_fatal_automatico', 'mult_critico', 'mult_critico_fatal', 'acerto_automatico', 'desvantagem_atacante', 'reducao_dano', 'reducao_dano_fixa', 'acao_padrao', 'acao_bonus', 'acao_reacao', 'percepcao_poder', 'ocultacao_poder', 'identificar_tipo_ataque', 'identificar_energia', 'detectar_ilusao', 'detectar_ilusao_dano', 'perceber_sem_visao', 'dano_dados', 'movimento', 'velocidade_zero', 'evasao', 'ajudar_bonus']);

// Propriedades que fazem sentido para o atributo escolhido (Ação/Reação não têm Multiplicador; Reação escolhe o efeito).
// Nome da propriedade na tela: a de cura aparece como "CURA (%)"; as outras, como sempre (em maiúsculas).
export const rotuloPropriedade = (p) => (String(p) === 'cura_percentual' ? 'CURA (%)' : String(p || '').toUpperCase());

export function getPropriedadesDoAtributo(atributo) {
    const a = String(atributo || '');
    if (a.startsWith('reacao_')) return PROPRIEDADES_REACAO;
    if (SO_BASE.has(a)) return ['base'];
    return PROPRIEDADE_OPTIONS;
}

// Mantém a propriedade atual se ela vale para o atributo; senão cai na primeira opção válida.
export function ajustarPropriedade(atributo, propriedadeAtual) {
    const opcoes = getPropriedadesDoAtributo(atributo);
    return opcoes.includes(propriedadeAtual) ? propriedadeAtual : opcoes[0];
}
