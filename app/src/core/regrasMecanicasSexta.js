// ==========================================
// 📘 MECÂNICAS DA MESA PARA A SEXTA-FEIRA — lógica pura. Continuação de core/regrasMesaSexta.js (que junta e procura os temas):
// as mecânicas de combate e do Grimório que ela não teria como deduzir das fichas.
//   { id, titulo, palavras, texto, textoMestre? } — `textoMestre` só é entregue ao Mestre (segredos que um jogador não deve ouvir).
// Mudou uma regra no código? Atualize o tema aqui (cada texto cita o módulo que manda nela).
// ==========================================

export const TEMAS_MECANICAS = [
    {
        id: 'expansao',
        titulo: '🌀 Expansão de Domínio',
        palavras: ['expansao', 'expansão', 'expansoes', 'expansões', 'dominio expandido', 'barreira', 'totem', 'acerto garantido', 'alma', 'disputa de expansoes', 'disputa de expansões'],
        texto: 'Habilidade máxima, única de cada personagem e ligada ao Poder, Infinity ou Singularidade dele; o custo é alto. Fica na categoria Expansões de Domínio do Grimório, e a área aparece no Mapa 2D ao ligar. Todas têm Acerto Garantido contra quem está dentro, bônus para o usuário e penalidades/efeitos nos inimigos. A área cresce 25% a cada vez que o Poder do usuário é 10x o Poder médio dos jogadores (nunca abaixo da base). Tipos: FECHADA (barreira; sair ou entrar pede teste, e a barreira também pode ser golpeada), ABERTA (o dobro da área; entrar é livre, sair é difícil; sustentada por um Totem no Mapa: destruiu o Totem, ela acaba) e ESPECIAL/Alma (leva os escolhidos para um plano separado na mesma cena: quem está dentro só alcança quem está dentro). Acaba na troca de cena, ao desligar, com a barreira quebrada, com o Totem destruído ou com a derrota do usuário (salvo opção em contrário). DISPUTA: duas áreas que se cruzam colidem; cada dono mantém os próprios bônus e não sofre as penalidades da outra, mas quem tem 1,5x ou mais de Poder desfaz a do mais fraco; a Alma, por ser outro plano, não entra na disputa. Domínio Simples e colisão também tiram o Acerto Garantido. (core/expansaoDominio.js)',
        textoMestre: 'A barreira da Fechada tem dois lados: o de dentro aguenta a Vida máxima do usuário e o de fora, metade; na INVERTIDA é o contrário, e o alvo não deve saber. O Totem tem metade da Vida máxima do usuário. No painel do Mapa o Mestre vê os números, libera ou tira alguém e julga tentativas descritas. (core/barreiraExpansao.js, core/planoExpansao.js)',
    },
    {
        id: 'dominio_simples',
        titulo: '🛡️ Domínio Simples',
        palavras: ['dominio simples', 'domínio simples', 'contra expansao', 'contra expansão'],
        texto: 'Marca de uma Habilidade ligada que cria uma área pequena em volta do usuário (padrão 2 casas, até 10) e o acompanha. Enquanto ligada: os golpes DELE contra quem está dentro ignoram Resistências, e Imunidades viram Resistência (50%); ele pode contra-atacar com a Reação quem o ataca de dentro (e reagir a quem entra ou se move ali); e não sofre as penalidades nem o Acerto Garantido das Expansões. Se marcado "absorve", recebe uma vez por rodada a energia que outro gastou num golpe feito de dentro da área. O custo é o custo por turno do item, e costuma ser alto. (core/dominioSimples.js)',
    },
    {
        id: 'arremesso',
        titulo: '💨 Arremesso, Empurrão e Estruturas',
        palavras: ['arremesso', 'arremessar', 'empurrao', 'empurrão', 'empurrar', 'puxao', 'puxão', 'puxar', 'estrutura', 'estruturas', 'escombros', 'parede', 'impacto'],
        texto: 'O Arremesso é automático: o próprio app decide depois do golpe. Só há tentativa quando o golpe tem "Empurra", tira 25% ou mais da Vida máxima ou vem de quem tem o dobro do Poder. Na tentativa há um teste secreto: Força de quem ataca contra o melhor entre Força e Constituição do alvo; contra o dobro do Poder o alvo falha direto. Paralisado, inconsciente ou dormindo falha; Surpreso, Cego ou sem ver o atacante tem desvantagem (e falha se ele tem 1,5x o Poder). Distância: a do "Empurra" ou 2 casas a cada 5% da Vida tirada. Bater em estruturas do Mapa causa dano de impacto e pode destruí-las, virando escombros. Num caso difícil que o personagem percebeu, o jogador pode DESCREVER como resiste, e o Mestre decide se ajuda. Os valores dos testes nunca são mostrados aos jogadores: não prometa nem revele números. (core/arremessoAutomatico.js, core/obstaculos.js)',
        textoMestre: 'O Mestre tem o interruptor 💨 do automático, o arremesso manual e o registro 📜 Arremessos com Reverter. Quem executa os arremessos é o aplicativo do Mestre: ele precisa estar conectado.',
    },
    {
        id: 'agarrao',
        titulo: '✊ Agarrão e 🔓 Tentar se livrar',
        palavras: ['agarrao', 'agarrão', 'agarrar', 'agarrado', 'segurar alguem', 'segurar alguém', 'livrar', 'soltar', 'imobilizado', 'preso', 'impedido'],
        texto: 'Agarrado é um estado com dono (quem segura). Quem segura e está ao lado pode gastar 1 Ação para arremessar o alvo: ele testa com muita dificuldade, e falha se o agarre é firme (3 acúmulos ou mais) ou se quem segura tem 1,5x o Poder. Quem está preso (Agarrado, Imobilizado, Impedido, Paralisado...) usa "🔓 Tentar se livrar" na ficha ou no Mapa: gasta 1 Ação, escolhe o teste e rola; o Mestre vê o total e decide. O Instinto Superior ajuda nesse teste com vantagem e uma dica do Mestre. (core/agarrao.js, core/livrar.js)',
    },
    {
        id: 'instinto',
        titulo: '🌌 Instinto Superior, Instinto Bestial e surpresa',
        palavras: ['instinto', 'instinto superior', 'instinto bestial', 'bestial', 'surpresa', 'surpreso', 'surpreendido', 'desprevenido'],
        texto: 'Instinto Superior (efeito instinto_superior): o corpo reage sozinho, então quem ataca o portador num golpe de alvo único rola com Desvantagem; cada uma cancela uma Vantagem do atacante. Atacar alguém Surpreso dá +1 Vantagem, salvo contra quem não pode ser surpreendido (imune_surpresa). O Instinto não é invencível: não age contra quem tem o dobro do Poder, contra quem tem engana_instinto, contra outro portador do Instinto (um desconta o outro) nem com o corpo preso ou incapacitado (salvo instinto_incapacitado). Instinto Bestial: Habilidade com a marca "🌌 É um Instinto?" = Bestial, normalmente com contra-ataque e percepção de ilusões pela dor. Marcar o item é o que deixa o app reconhecer o Instinto de cada um. (core/instintoSuperior.js, core/nervos.js)',
    },
    {
        id: 'nervos',
        titulo: '🧠 Sistema Nervoso (Forma de raio + Instinto Superior)',
        palavras: ['nervo', 'nervos', 'sistema nervoso', 'espasmo', 'curto circuito', 'curto-circuito', 'golpe desviado', 'passo forcado', 'passo forçado', 'romper o instinto'],
        texto: 'Só para quem tem, ligados juntos, uma Forma com o efeito sistema_nervoso (valor 1 a 3 = máximo de Nervos por alvo) e o Instinto Superior, e só no combate. Um inimigo por vez (ligar outro solta o anterior, salvo com sistema_nervoso_livre). Um golpe de Raio/Energia que causa dano deixa 1 Nervo no alvo (1 por rodada); um contra-ataque que cancela o golpe deixa mais 1. O Instinto do alvo falha contra o dono com 1 Nervo e contra todo o lado dele com 2. Comandos (painel 🧠 Nervos; 1 Reação cada, um por rodada em cada alvo; com 3 Nervos, um dos de nível 1 ou 2 por rodada sai de graça): 1 Nervo: Espasmo, Puxar o Fio; 2: Braço Morto, Reflexo Roubado; 3: Golpe Desviado, Passo Forçado, Curto-Circuito, Romper o Instinto (os de 3 queimam os Nervos, um por cena em cada alvo). Manter custa Aura por turno, e parte da dor do alvo volta para o dono. O alvo pode gastar 1 Ação para expulsar um Nervo; quem tem o dobro do Poder ou sem_nervos ignora tudo. (core/sistemaNervoso.js)',
    },
    {
        id: 'fusao',
        titulo: '🔀 Fusão de Poderes e Formas',
        palavras: ['fusao', 'fusão', 'fundir', 'fundido', 'perfeita', 'imperfeita', 'spirit dive'],
        texto: 'No Grimório, "🔀 Fundir Poderes e Formas" junta de 2 a 4 itens que ficam ligados num item novo, com os efeitos ativos de todos. IMPERFEITA (como nasce): vale a soma, como se todos estivessem ligados (x50 e x50 em mformas = x100), ou o total escrito à mão no cartão. PERFEITA: os multiplicadores iguais se multiplicam (x2500); só o Mestre libera. A Fusão não fica ligada junto com as origens dela. "🔄 Refazer com os valores de agora" copia de novo os valores atuais das origens. (core/fusao.js, core/fusaoConta.js)',
    },
    {
        id: 'treino',
        titulo: '🏋️ Treinos',
        palavras: ['treino', 'treinos', 'treinar', 'treinamento', 'sincronia'],
        texto: 'No Grimório, um personagem treina de 1 a 4 itens (Formas, Poderes, Habilidades) por um número de dias DA HISTÓRIA. Só o Mestre cria o treino e avança os dias. Conforme avança, a Maestria de cada item sobe até a final combinada; com 2 ou mais Formas no mesmo treino, sobe também a Sincronia, que faz usá-las juntas cansar menos. O Mestre pode pôr Pontos de Prestígio no fim e uma lista de desbloqueios que libera um a um. (core/treino.js)',
    },
    {
        id: 'grimorio_uso',
        titulo: '🌳 Grimório: como se usa, origem e requisitos',
        palavras: ['como se usa', 'requisito', 'requisitos', 'aumentar ca', 'corrigir valor', 'editar efeito', 'origem', 'nasce de', 'derivada', 'variacao', 'variação', 'arvore de habilidades', 'árvore de habilidades', 'infusao', 'infusão', 'uso direto', 'desarmado', 'tipo de arma', 'um por vez', 'postura', 'posturas', 'bloqueio', 'recarga'],
        texto: 'Toda Habilidade responde três perguntas. COMO SE USA: Liga/Desliga (vale em todo golpe enquanto ligada), Ataque (entra no próximo golpe e desliga), Infusão (Ação Bônus; o dano soma ao próximo golpe) ou Uso direto (botão Usar: escolhe os alvos e aplica dano, estados, cura ou empurrão na hora; o dano é o número rolado, como na Fórmula Livre do Ataque, e a caixa "Proporcional à Vida do alvo" faz cada ponto rolado valer 0,5% da Vida, só para poucos dados). ORIGEM ("nasce de"): outra Habilidade, Forma, Poder, Técnica, arma, Arma Espiritual ou Pacto; só organiza a árvore do Grimório. REQUISITOS: o que precisa valer agora, como um item ligado, um tipo de arma, estar desarmado, uma arma, um Pacto ou um contador mínimo; faltando, ela fica bloqueada, e só o Mestre libera à mão. CA: o efeito ca (propriedade base) soma o mesmo valor à Evasiva e à Resistência; evasiva ou resistencia sobem só uma. Corrigir um número: ao editar o item, o valor de cada efeito já registrado é um campo na própria linha (Enter confirma, Esc desfaz), sem apagar e criar de novo. Outras opções do item: grupo "só um por vez" (ligar um desliga os outros), custo por turno, recarga em turnos, usos por cena, teste para ligar, bloqueio depois do uso (fica turnos sem gastar uma energia) e aura por turno (área em volta ou fixa no chão que age em quem começa o turno dentro). (core/requisitosHabilidade.js, core/usoHabilidade.js, core/usoDireto.js)',
    },
    {
        id: 'reacoes',
        titulo: '↩️ Reações e jogadas de defesa',
        palavras: ['reacao', 'reação', 'reacoes', 'reações', 'contra-ataque', 'contra ataque', 'contra-atacar', 'contra atacar', 'redirecionar', 'desorientacao', 'desorientação', 'ajudar', 'segurar acao', 'segurar ação', 'evasao', 'evasão', 'projetil', 'projétil', 'golpe repetido', 'concentrar', 'indesviavel', 'indesviável', 'imbloqueavel', 'imbloqueável', 'esquiva', 'esquivar', 'bloquear'],
        texto: 'Ao ser atacado, além de Esquiva ou Bloqueio, a pessoa pode ter: ⚔️ Contra-atacar (contra_cancelar gasta a Reação, contra_cancelar_livre não): rola um Acerto normal; acertou, o golpe inimigo inteiro é cancelado; errou, escolhe a defesa. 🔀 Redirecionar: passa um golpe de alvo único para uma criatura ao lado. Um golpe INDESVIÁVEL acerta quem escolhe Esquiva, e um IMBLOQUEÁVEL, quem escolhe Bloqueio (caixas na Habilidade, na Técnica, na arma ou só no golpe da vez, na rolagem do Acerto); quem defende só descobre depois de escolher. Efeitos que agem sozinhos: evasao (parte do dano de área some para quem esquivou mal), desviar_projetil (teste de Destreza contra golpe à distância) e golpe_repetido (quem repete contra ela o mesmo golpe rola com desvantagem). Opções de turno: 🤝 Ajudar (o próximo Acerto do aliado contra aquele inimigo tem vantagem), ⏳ Segurar Ação e 🧘 Concentrar os sentidos (procura ilusões; custa 1 Ação, ou menos com concentrar_bonus/concentrar_livre). (core/semDefesa.js, core/contraAtaque.js, core/redirecionar.js, core/ajudar.js, core/segurarAcao.js)',
    },
    {
        id: 'adaptacao_poder',
        titulo: '🧬 Adaptação por diferença de Poder e por tipo de ataque',
        palavras: ['adaptacao', 'adaptação', 'adaptar', 'origem da adaptacao', 'origem da adaptação', 'conversao adaptativa', 'conversão adaptativa', 'adaptacao_tipo'],
        texto: 'POR PODER: no começo do turno do portador, se o oponente mais forte tem mais Poder, ele ganha uma fração dessa diferença (50% da diferença; 65% se vem de um Infinity, 80% de uma Singularidade; o valor posto à mão na ficha vence). Se já iguala ou supera o oponente, repete o ganho do turno anterior (zero se nunca ganhou). Os ganhos se multiplicam durante a luta; no fim, a MÉDIA dos turnos vira Poder permanente, com a aprovação do Mestre. A ORIGEM diz de onde ela vem (um item do Grimório ou um texto) e se é PASSIVA (sempre age) ou ATIVA (só com a origem ligada). POR TIPO (efeito adaptacao_tipo): cada golpe recebido dá N% de resistência contra os próximos golpes do mesmo tipo, até o teto (50%, ou adaptacao_tipo_teto; 100 = imune); zera no fim da luta. É diferente da Adaptação Infinita. (core/adaptacao.js, core/origemAdaptacao.js, core/adaptacaoTipo.js)',
    },
    {
        id: 'prestigio',
        titulo: '🏅 Pontos de Prestígio e histórico',
        palavras: ['prestigio', 'prestígio', 'pontos de prestigio', 'pontos de prestígio', 'historico', 'histórico', 'distribuir'],
        texto: 'O Mestre e os Co-Mestres dão Pontos de Prestígio, e o jogador distribui na própria ficha. (core/prestigioDistribuicao.js)',
        textoMestre: 'No Painel do Mestre dá para definir uma quantidade e escolher vários personagens de uma vez, com o motivo (combate, treino...). O histórico, que só o Mestre vê, guarda cada vez que alguém recebeu ou perdeu pontos: quem deu, quanto, quando e por quê. (core/prestigioHistorico.js)',
    },
    {
        id: 'multiplicadores',
        titulo: '⚡ Multiplicadores e Disputa de Poder',
        palavras: ['multiplicador', 'multiplicadores', 'mformas', 'mgeral', 'mbase', 'mabs', 'munico', 'poder direto', 'poder_direto', 'disputa de poder', 'poder calculado', 'scouter', 'assassin', 'assassino', 'caster', 'moon cancer', 'presenca ocultada', 'presença ocultada'],
        texto: 'O efeito poder_direto multiplica o Poder Calculado, e o valor é o próprio número: 50 = x50. Dentro da MESMA propriedade os valores se somam (mformas 50 e mformas 10 = x60); propriedades diferentes se multiplicam (mformas 50 com mgeral 20 = x1000); munico multiplica por cima de tudo. Valor abaixo de 1 é bônus (0,5 = x1,5). DISPUTA DE PODER: o dano depende da diferença entre os Poderes, medida em cima do mais fraco. Com 10% a mais, o forte causa 1,1x e recebe 0,9x; com o dobro, o fraco já não causa dano. CLASSES COM BÔNUS SÓ NO GOLPE (Assassin com a Presença Ocultada, Caster em Conjuração, Moon Cancer com o seu arauto): o x10 (x50 no Candidato, x100 no Grand) serve para alcançar quem é mais forte; contra um igual ou mais fraco, o bônus para em 1,5x (1,75x no Candidato, 2x no Grand). A conta é separada para cada alvo do golpe, vale para o dano e para o Acerto, e não muda o Poder da ficha nem a defesa; para arremessar alguém só pela diferença de Poder, o bônus apenas empata (é preciso ter o dobro de verdade). Multiplicadores de Dano não existem mais: tudo vira Poder. Nos Poderes do Grimório também não existe multiplicador de Status, Vida ou Energia: todo multiplicador desses vale como Poder direto do MESMO tipo e não muda mais o Status; num mesmo Poder fica só o maior de cada tipo (Poder x40 Absoluto com Status x50 Absoluto = Poder x50 Absoluto). Ao criar ou editar um Poder, use sempre poder_direto para multiplicador. O único multiplicador de dano que sobra é o do Crítico. (core/poder.js, core/disputaPoder.js, core/multiplicadorComoPoder.js)',
    },
    {
        id: 'tipos_dano',
        titulo: '🩸 Tipos de Dano e golpes especiais',
        palavras: ['tipo de dano', 'tipos de dano', 'lacerante', 'necrotico', 'necrótico', 'psiquico', 'psíquico', 'dano verdadeiro', 'execucao', 'execução', 'sneak attack', 'assassino', 'bloqueado', 'membro inutilizado'],
        texto: 'Dano Verdadeiro ignora reduções, resistências e imunidades. Lacerante atravessa defesas físicas; Necrótico, as energéticas; Psíquico é o do Genjutsu. (A exceção é o Modo Logia: veja o tema logia.) Um golpe pode ter "Ao acertar": curar ou dar energia a quem acertou, drenar ou enfraquecer o alvo, repetir parte do dano no próximo turno dele (repetirDanoAlvo) ou derrubar quem sobrar com pouca Vida (executarAlvo). "Se bloqueado" faz parte do dano passar por quem bloqueia. poder_do_golpe aumenta o Poder só em certos golpes (de uma energia, corpo a corpo ou à distância). O Sneak Attack vale sempre para a classe Assassino, e imune_sneak protege dele (menos contra dificil_de_detectar). (core/tiposDano.js, core/aoAcertar.js)',
    },
    {
        id: 'energia_extra',
        titulo: '☕ Recuperar, converter e imbuir energia e elemento',
        palavras: ['descanso curto', 'converter energia', 'conversao', 'conversão', 'converter elemento', 'imbuir', 'imbuida', 'imbuída', 'afinidade elemental', 'absorver'],
        texto: 'São efeitos do Grimório, só para quem os tem. descanso_curto: recupera essa % da Vida e das energias fora da luta, sem zerar Fadiga, usos nem recargas. converter_energia: passa pontos de uma energia para outra (o valor é a % que chega). converter_elemento: todo golpe elemental recebido conta como outro elemento na defesa. imbuir_arma: usar uma Técnica ou Habilidade de um elemento com a arma na mão deixa parte dos dados na arma nos golpes seguintes. dominio_elemental: soma níveis de Domínio num elemento enquanto a fonte está ligada. elemento_no_corpo: a Forma deixa o personagem envolto num elemento, o que conta nas Vantagens entre Elementos. (core/descansoCurto.js, core/converterEnergia.js, core/converterElemento.js, core/imbuirArma.js)',
    },
    {
        id: 'arma_espiritual',
        titulo: '📜 Arma Espiritual: Contrato e Formas de combate',
        palavras: ['arma espiritual', 'contrato', 'formas de combate', 'formas da arma', 'relicario', 'relicário', 'ignora_contrato', 'quebra', 'durabilidade'],
        texto: 'No Relicário. CONTRATO: com ele, quem está com a Arma Espiritual em uso não empunha arma comum; o efeito ignora_contrato suspende isso enquanto vale, e armas marcadas como geradas pelo próprio poder podem ser usadas. FORMAS DE COMBATE: a mesma arma vira outras (cada uma com dano, tipo e atributos próprios); o jogador troca no Relicário, na aba Ataque ou no Mapa. No Arsenal, um item pode ter "quebra com" (quanto dano direto aguenta); as poções têm o botão Usar em Relicário > Suprimentos. (core/contratoArma.js, core/formasDaArma.js, core/durabilidade.js)',
    },
    {
        id: 'invocacao',
        titulo: '👥 Invocar cópias e espíritos',
        palavras: ['invocar', 'invocacao', 'invocação', 'clone', 'clones', 'copia', 'cópia', 'copias', 'cópias', 'sombra', 'sombras', 'espirito', 'espírito', 'familiar'],
        texto: 'Uma Habilidade de Uso direto pode invocar: cópias de quem usa (quantidade fixa ou em dado, com a ficha dele) ou um ser com ficha própria, escolhido entre os NPCs da mesa. Aparecem no Mapa ao lado do dono, o Mestre os conduz como NPCs e somem em Dispensar. Podem ser invisíveis ou imunes (inclusive "só cai com Selo"). (core/invocacao.js)',
    },
    {
        id: 'genjutsu',
        titulo: '🌀 Genjutsu e ilusões',
        palavras: ['genjutsu', 'ilusao', 'ilusão', 'ilusoes', 'ilusões', 'sentidos', 'detectar_ilusao', 'cego', 'invisivel', 'invisível'],
        texto: 'Um Genjutsu (rank 1 a 10) engana os Sentidos do alvo. Se ele não sabe da tentativa, cai sozinho; se sabe, testa Sabedoria. Quem detecta: detectar_ilusao percebe na hora que há algo errado (sem saber o quê) e detectar_ilusao_dano, depois de levar dano. O Genjutsu SUTIL não é percebido na hora: é preciso se concentrar (perceber pela dor e o teste de quem desconfia continuam valendo). Detectar não é ser imune: a força do Genjutsu disputa com a da detecção. Se perguntarem a um jogador se ele está numa ilusão, não confirme nem negue. (core/ilusoes.js)',
        textoMestre: 'O painel do Mestre mostra as ilusões ativas, quem está sob elas e o resultado dos testes, e as encerra.',
    },
];
