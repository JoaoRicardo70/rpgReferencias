// ==========================================
// 🌌 CATÁLOGO DA FORÇA (Plano F). Dados puros: os três Lados (Luz, Sombrio, Neutro, de Star Wars) e as Famílias
// (Luz: Solar, Arco, Vácuo, Estase, Filamento; Trevas: Mácula, Umbra, Fratura, Estigma, Corrosão, no formato das subclasses do Destiny).
// custo: { min, max } em % da barra de Força (faixa = o jogador escolhe quanto gastar); null = técnica de maestria
// (custo cai com a maestria e no nível máximo vira passiva, 0%). Regras de uso em core/forca.js.
// ==========================================

export const LADOS_FORCA = [
    { id: 'luz', rotulo: 'Lado da Luz', icone: '☀️' },
    { id: 'sombrio', rotulo: 'Lado Sombrio', icone: '🌑' },
    { id: 'neutro', rotulo: 'Neutro', icone: '⚖️' },
];

export const CATEGORIAS_FORCA = [
    { id: 'tecnica', rotulo: 'Técnica', icone: '✨' },
    { id: 'granada', rotulo: 'Granada', icone: '💣' },
    { id: 'corpo', rotulo: 'Corpo a corpo', icone: '👊' },
    { id: 'defensiva', rotulo: 'Defensiva', icone: '🛡️' },
    { id: 'ultimate', rotulo: 'Ultimate', icone: '🌟' },
];

// Custo padrão das técnicas das Famílias (escolha do usuário: "mais baratas"). O Mestre ajusta por técnica na ficha.
export const CUSTO_PADRAO_FAMILIA = { granada: 10, corpo: 10, defensiva: 15, ultimate: 60 };

export const FAMILIAS_FORCA = [
    { id: 'solar', rotulo: 'Solar', lado: 'luz', icone: '🔥', tema: 'A Chama Purificadora' },
    { id: 'arco', rotulo: 'Arco', lado: 'luz', icone: '⚡', tema: 'A Corrente Cinética' },
    { id: 'vacuo', rotulo: 'Vácuo', lado: 'luz', icone: '🌀', tema: 'A Gravidade e o Espaço' },
    { id: 'estase', rotulo: 'Estase', lado: 'luz', icone: '❄️', tema: 'A Ordem e a Cristalização' },
    { id: 'filamento', rotulo: 'Filamento', lado: 'luz', icone: '🧵', tema: 'A Trama Cósmica' },
    { id: 'macula', rotulo: 'Mácula', lado: 'sombrio', icone: '🩸', tema: 'A Praga Orgânica' },
    { id: 'umbra', rotulo: 'Umbra', lado: 'sombrio', icone: '🌑', tema: 'O Colapso' },
    { id: 'fratura', rotulo: 'Fratura', lado: 'sombrio', icone: '💠', tema: 'O Trauma' },
    { id: 'estigma', rotulo: 'Estigma', lado: 'sombrio', icone: '🔯', tema: 'O Ocultismo' },
    { id: 'corrosao', rotulo: 'Corrosão', lado: 'sombrio', icone: '☣️', tema: 'A Entropia' },
];

// Ids fixos para nomes que mudaram depois que a técnica já podia estar ensinada (o id não muda, quem conhece não perde).
const IDS_FIXOS = { 'Ruptura/Corte da Força': 'luz-ruptura-da-forca', 'Turbilhão/Maelstrom da Força': 'sombrio-turbilhao-da-forca', 'Doppelgänger / Duplicata': 'neutro-duplicata' };
const slug = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const faixa = (min, max = min) => ({ min, max });

// [nome, nome original, custo (número, [min,max] ou null), descrição]
const LADO_LUZ = [
    ['Vínculo Animal', 'Animal Bond', [5, 20], 'Controla animais de várias formas, como montaria ou fera de guarda.'],
    ['A Arte do Pequeno', 'Art of the Small', null, 'Pela meditação, encolhe a um tamanho microscópico e altera átomos.'],
    ['Feixe de Luz', 'Beam of Light', 40, 'Canaliza a Força de um planeta num feixe colossal de luz, com destruição em massa.'],
    ['Limpar a Mente', 'Cleanse Mind', [10, 50], 'Purifica os alvos de poderes que alteram a mente.'],
    ['Julgamento Elétrico', 'Electric Judgment', 40, 'Raios elétricos amarelos disparados das pontas dos dedos e das mãos.'],
    ['Apagão Mental', 'Flashburn', 30, 'Desliga áreas da mente diante de um trauma: os detalhes dolorosos não ficam na memória.'],
    ['Cegueira da Força', 'Force Blinding', 25, 'Clarão de energia que cega o alvo por um tempo.'],
    ['Iluminação da Força', 'Force Enlightenment', null, 'Eleva as habilidades mais treinadas ao grau mais alto já alcançado.'],
    ['Harmonia da Força', 'Force Harmony', null, 'Vários usuários unem a energia numa manifestação pura do Lado da Luz.'],
    ['Luz da Força', 'Force Light', [10, 50], 'Enfraquece a ligação do alvo com o Lado Sombrio e expurga manifestações sombrias de uma área.'],
    ['Atordoamento da Força', 'Force Stun', 35, 'Amortece os sentidos e a percepção do alvo, inibindo a maior parte dos movimentos.'],
    ['Estase da Força', 'Force Stasis', 50, 'Versão mais forte do Atordoamento: estado quase catatônico que congela o alvo no lugar.'],
    ['Bravura da Força', 'Force Valor', [10, 50], 'Aumenta velocidade, precisão, destreza e determinação de si e dos aliados.'],
    ['Transe de Hibernação', 'Hibernation Trance', null, 'Hibernação profunda que exige o mínimo de ar e sustento por longos períodos.'],
    ['Ionizar', 'Ionize', 25, 'Sobrecarrega ou danifica sistemas eletrônicos, droides e consoles.'],
    ['Truque Mental', 'Mind Trick', [10, 50], 'Influencia a mente do alvo pelo poder da sugestão.'],
    ['Morichro', 'Morichro', 60, 'Desacelera as funções do corpo do alvo até uma animação suspensa de longo prazo.'],
    ['Surto em Plantas', 'Plant Surge', 30, 'Acelera o crescimento das plantas para capturar e enredar alvos.'],
    ['Sono-Restaurador-no-Perigo', 'Restful-Sleep-in-Danger', null, 'Sono restaurador sem perder a noção dos arredores.'],
    ['Revitalizar', 'Revitalize', 25, 'Revitaliza um alvo cansado, ferido ou inconsciente com a energia da Força.'],
    ['Ruptura/Corte da Força', 'Sever Force', 60, 'Parede de luz que corta a ligação do alvo com a Força; um dos ataques Jedi mais poderosos.'],
    ['Senso da Verdade', 'Truth-Sense', null, 'Sente pela Força se o alvo está dizendo a verdade.'],
    ['Palavras de Banimento', 'Words of Banishment', 100, 'Aprisiona para sempre um oponente formidável, muitas vezes ao custo da vida do usuário.'],
];

const LADO_SOMBRIO = [
    ['Sangramento', 'Bleeding', 20, 'Despeja ódio e dor num cristal kyber até ele ficar carmesim (sabres vermelhos).'],
    ['Teia de Controle', 'Control Web', [10, 50], 'Teia que controla mentalmente quem fica preso nela.'],
    ['Visão de Cadáver', 'Corpse Vision', 40, 'Espíritos de Lordes Sombrios criam ilusões, como imagens íntimas do passado da vítima.'],
    ['Criar Aparição da Força', 'Create Force Wraith', 40, 'Cria criaturas sombrias não sencientes que cumprem ordens.'],
    ['Esmagar Oposição', 'Crush Opposition', [10, 50], 'Mina a força de vontade de todos ao redor.'],
    ['Aura Sombria', 'Dark Aura', 40, 'Carrega o ar de energia maliciosa que fere e desacelera quem entra.'],
    ['Armadilha de Energia Sombria', 'Dark Energy Trap', 35, 'Concentração intensa de poder sombrio que aprisiona vítimas.'],
    ['Lança Sombria', 'Darkshear', 25, 'Forja uma lança imperceptível de energia sombria.'],
    ['Drenar Conhecimento', 'Drain Knowledge', 60, 'Extrai conhecimento de alvos sencientes sem consentimento.'],
    ['Dwomutsigsa', 'Dwomutsigsa', 35, 'Encantamento antigo que invoca o Demônio de Fumaça.'],
    ['Ódio', 'Hatred', null, 'Imersão total no Lado Sombrio, irradiando ondas de ódio palpável.'],
    ['Estrangulamento da Força', 'Force Choke', 15, 'Telecinese que agarra a garganta do alvo e corta o ar.'],
    ['Destruição da Força', 'Force Destruction', 60, 'Campo de energia massivo arremessado em qualquer direção, vaporizando o caminho.'],
    ['Drenagem da Força', 'Force Drain', null, 'Sifona a energia vital de um ser orgânico; dominada, exaure a vítima quase na hora.'],
    ['Turbilhão/Maelstrom da Força', 'Force Maelstrom', 65, 'Bolha de proteção, telecinese e relâmpago juntos: protege o usuário enquanto devasta ao redor.'],
    ['Tempestade da Força', 'Force Storm', 90, 'Abre fendas no hiperespaço que deslocam objetos e despedaçam a superfície de planetas.'],
    ['Caminhada da Força', 'Force Walk', [10, 50], 'Prende fantasmas Sith inquietos a si e sifona poder deles.'],
    ['Vento da Força', 'Force Wind', 60, 'Torce correntes de ar em tornados destrutivos.'],
    ['Mechu-Deru', 'Mechu-Deru', 40, 'Entende a mecânica por intuição e controla máquinas e robôs.'],
    ['Bomba de Pensamento', 'Thought Bomb', 50, 'Ritual de Lordes Sith unidos: explosão que aniquila corpo e espírito de todo sensível à Força no raio.'],
    ['Transferência de Essência', 'Transfer Essence', 100, 'Transfere a consciência para outro corpo ou objeto, escapando da morte.'],
    ['Relâmpago da Força', 'Force Lightning', 60, 'Descarga elétrica das pontas dos dedos que causa dor severa.'],
    ['Relâmpago da Força Vermelho', 'Force Lightning (Red)', 60, 'A variante vermelha do Relâmpago da Força: descarga elétrica das pontas dos dedos, dor severa e possível desfiguração.'],
];

const LADO_NEUTRO = [
    ['Meditação de Batalha', 'Battle Meditation', null, 'Aumenta resistência, moral e destreza dos aliados e corrói a vontade de lutar da oposição.'],
    ['Desintoxicar Veneno', 'Detoxify Poison', null, 'Expurga venenos (e álcool) do corpo muito mais rápido.'],
    ['Doppelgänger / Duplicata', 'Doppelgänger', null, 'Cria duplicatas breves de si e sente tudo o que elas sentem.'],
    ['Empatia da Força', 'Force Empathy', null, 'Sente pensamentos, motivações, emoções e segredos do alvo.'],
    ['Cura da Força', 'Force Healing', null, 'Acelera a cura natural, unindo ossos e carne.'],
    ['Salto da Força', 'Force Jump', null, 'Aumenta o salto natural do usuário.'],
    ['Velocidade da Força', 'Force Speed', null, 'Aumenta a velocidade e o tempo de reação.'],
    ['Rastreamento da Força', 'Force Track', null, 'Rastreia alvos pela presença da Força, até a grandes distâncias.'],
    ['Navegação Instintiva', 'Instinctive Navigation', null, 'Acha uma rota rápida e segura pelo hiperespaço sem computador.'],
    ['Malacia', 'Malacia', null, 'Tontura e náusea fortes que viram o equilíbrio do alvo contra ele.'],
    ['Múltiplos Tons da Força', 'Many Shades of the Force', null, 'Usa todo o espectro da Força, como um arco-íris em vez de luz e trevas.'],
    ['Caminhada da Memória', 'Memory Walk', null, 'Entra na mente da vítima e a faz reviver as piores memórias.'],
    ['Mnemoterapia', 'Mnemotherapy', null, 'Vê as memórias do alvo e as apaga.'],
    ['Precognição', 'Precognition', null, 'Pressente eventos antes que aconteçam.'],
    ['Psicometria', 'Psychometry', null, 'Pelo toque, obtém informações sobre eventos e pessoas ligadas a um objeto.'],
    ['Telecinese', 'Telekinesis', null, 'Levanta, move, empurra, puxa e manipula objetos com a Força.'],
    ['Barreira da Força', 'Force Barrier', null, 'Barreira de energia em si, num aliado ou num inimigo: dificulta o uso da Força contra ele e aumenta a resistência (×Único definido pelo Mestre).'],
    ['Aprimoramento Físico', 'Physical Enhancement', null, 'Aumenta os 6 atributos, o dano e a CA (valor varia de usuário para usuário e com o tempo).'],
];

// Famílias: { granada: [[nome, descrição]], corpo, defensiva, ultimate }
const FAMILIAS = {
    solar: {
        granada: [
            ['Incendiária', 'Pilar contínuo e estático de chamas purificadoras.'],
            ['Fusão Estelar', 'Gruda no alvo e oblitera armaduras pesadas.'],
            ['Enxame', 'Libera drones flamejantes teleguiados que caçam alvos próximos.'],
            ['Curativa', 'Domo que regenera aliados na hora (Cura da Força).'],
            ['Termite', 'Parede linear de fogo que avança pelo chão.'],
            ['Erupção', 'Armadilha que explode de baixo para cima e arremessa oponentes.'],
            ['Luz Pura', 'Purifica o terreno e cega os inimigos sem matar (Luz e Cegueira da Força).'],
            ['Estrela Binária', 'Duas orbes solares em órbita de infinito queimam o que atravessam.'],
        ],
        corpo: [
            ['Palma Cauterizante', 'Soco tão quente que sela o corte e deixa queimadura contínua.'],
            ['Faca Explosiva', 'Lâmina de Força que gruda no alvo e detona.'],
            ['Martelo Cadente', 'Martelo de chamas arremessado, que pode ser pego de volta.'],
            ['Estocada Radiante', 'Avanço hipervelocíssimo que deixa rastro de fogo.'],
            ['Golpe Celestial', 'Feixe concentrado pela palma que repele grandes ameaças (Feixe de Luz).'],
            ['Toque Revitalizante', 'Cura um aliado próximo passando a própria barra para ele (Revitalizar).'],
            ['Corte Solar', 'Arco cortante de fogo à frente, de curto alcance.'],
            ['Impacto de Supernova', 'Soco no chão depois de um salto: onda de choque de queimadura.'],
        ],
        defensiva: [
            ['Transe de Hibernação', 'Paralisa o próprio corpo e recupera a vida enquanto irradia calor intocável.'],
            ['Barreira de Fogo', 'Escudo de chamas que incinera projéteis.'],
            ['Aura de Bravura', 'Grito que acelera a regeneração e reduz o dano da equipe (Bravura da Força).'],
            ['Mergulho Fênix', 'Queda rápida do ar que cura a si e aos aliados na área.'],
        ],
        ultimate: [
            ['Poço do Resplendor', 'Espada de luz no solo: aura imensa que cura e amplifica o dano dos aliados.'],
            ['Tiro Dourado', 'Arma flamejante de Força com tiros que desintegram inimigos.'],
            ['Marreta Ardente', 'Martelo colossal girando como ciclone; dispara tornados solares teleguiados.'],
            ['Lâmina da Alvorada', 'Espada estelar: levita e lança arcos cósmicos de fogo sobre a arena.'],
            ['Dança dos Astros', 'Chuva de adagas solares explosivas como meteoros.'],
            ['Muralha de Luz', 'Barreira ciclópica que anula as Trevas e os ataques numa região colossal.'],
        ],
    },
    arco: {
        granada: [
            ['Pulso', 'Anéis concêntricos de eletricidade pulsando no solo.'],
            ['Relâmpago', 'Gruda em paredes e emite cones repetidos de choque.'],
            ['Íons', 'Pulso eletromagnético que derruba escudos e frita droides, sem ferir a vida (Ionizar).'],
            ['Trovejante', 'Estampido ensurdecedor seguido de um relâmpago de dano alto.'],
            ['Estática', 'Campo minado elétrico invisível que desacelera e paralisa.'],
            ['Condução', 'Raio que salta em cadeia de inimigo em inimigo.'],
            ['Cega', 'Flashbang voltaico que cega e ensurdece sem dano (Cegueira da Força).'],
            ['Choque', 'Repuxo que ricocheteia inimigos contra paredes.'],
        ],
        corpo: [
            ['Golpe Relâmpago', 'Soco de altíssima tensão que desorienta a visão do alvo.'],
            ['Palma Trovejante', 'Soco que não encosta: explosão sonora a palmos do alvo.'],
            ['Punho Elétrico', 'O braço vira condutor e solta ganchos rapidíssimos.'],
            ['Corrente Contínua', 'Energia constante pelos dedos, como um taser letal.'],
            ['Ataque Veloz', 'Converte a corrida num soco balístico imparável.'],
            ['Julgamento Direto', 'Relâmpago esmeralda que paralisa nervos sem agonia (Julgamento Elétrico).'],
            ['Salto Cinético', 'Mergulha do alto com os joelhos eletrificados sobre a guarda do oponente (Salto da Força).'],
            ['Fuga Voltaica', 'Desvio instantâneo que deixa uma imagem elétrica que explode em quem bater.'],
        ],
        defensiva: [
            ['Barreira Eletromagnética', 'Escudo frontal que derrete projéteis de metal no ar.'],
            ['Evasão Rápida', 'Um passo em que o tempo ao redor fica em câmera lenta (Velocidade da Força).'],
            ['Deflexão Cinética', 'Braços energizados rebatem tiros e artilharia.'],
            ['Absorção de Energia', 'Engole lasers e raios com as mãos para recarregar a própria barra.'],
        ],
        ultimate: [
            ['Trovoada', 'O corpo vira um míssil voltaico que cruza o mapa e oblitera o alvo no chão.'],
            ['Dançarino Lacerante', 'Bastão de relâmpagos com combos velozes que desviam e refletem golpes.'],
            ['Raio do Caos', 'Paira e dispara pelas mãos um feixe contínuo de relâmpago.'],
            ['Punhos da Destruição', 'Manoplas de tempestade: ondas de choque no chão e investidas de ombro.'],
            ['Lança Relâmpago', 'Cajado cravado no solo que vira para-raios de aniquilação contínua.'],
            ['Transe Tempestuoso', 'Flutua soltando relâmpagos que saltam para dezenas de inimigos.'],
        ],
    },
    vacuo: {
        granada: [
            ['Vórtice', 'Mini-singularidade que puxa e tritura inimigos para o centro.'],
            ['Axiônica', 'Três rastreadores de matéria escura que perseguem oponentes.'],
            ['Supressora', 'Cala e cancela na hora as habilidades e ultimates do alvo.'],
            ['Implosão', 'Retrai a explosão num ponto e expande lâminas de espaço distorcido.'],
            ['Espaço-Tempo', 'Esfera que reduz muito a velocidade dos projéteis inimigos.'],
            ['Singularidade Leve', 'Suspende os oponentes no ar, indefesos por um tempo.'],
            ['Atrativa', 'Gruda na parede e puxa inimigos das coberturas para campo aberto.'],
            ['Magnética', 'Gruda na armadura e detona duas vezes: no escudo e na estrutura.'],
        ],
        corpo: [
            ['Empurrão Telecinético', 'A repulsão clássica que lança o oponente longe (Telecinese).'],
            ['Puxão Gravitacional', 'Arranca o inimigo do chão em direção ao usuário.'],
            ['Drenagem Neutra', 'Soco de vácuo que rouba estamina e cura quem atacou.'],
            ['Lâmina de Vácuo', 'Golpe giratório com escudo de antebraço afiado.'],
            ['Impacto Denso', 'Soma a gravidade da arena ao soco no momento da colisão.'],
            ['Toque Supressor', 'Agarra e infunde vácuo, embaralhando os sentidos do alvo.'],
            ['Empurrão Defensivo', 'Pulso de 360º que afasta vários alvos.'],
            ['Repulsão de Espaço', 'Comprime a pressão em volta da cabeça do oponente, causando concussão.'],
        ],
        defensiva: [
            ['Ocultação da Força', 'Dobra luz e espaço: invisível ao olho e ao calor.'],
            ['Barreira de Vórtice', 'Escudo giratório que reflete tiros e fortalece o próximo ataque físico.'],
            ['Mergulho Gravitacional', 'Triplica o peso no ar e cai quebrando a formação abaixo.'],
            ['Esquiva Intangível', 'Rolamento em forma espectral, imune a dano físico e lasers.'],
        ],
        ultimate: [
            ['Amparo da Aurora', 'Cúpula imutável que blinda o time e dá o buff defensivo mais forte a quem atravessa.'],
            ['Âncora Sombria', 'Flechas gravitacionais que prendem inimigos num campo e cortam a ligação com a Força Viva (Ruptura/Corte da Força).'],
            ['Lâminas Espectrais', 'Duas adagas e invisibilidade contínua para rasgar linhas inimigas.'],
            ['Distorção Nova', 'Teleportes curtos seguidos, com pulsos roxos devastadores a cada salto.'],
            ['Escudo Sentinela', 'Escudo imenso para avançar, bloquear (aumenta o dano dos aliados que atiram através) ou arremessar quicando.'],
            ['Bomba Nova', 'Esfera de gravidade que aniquila e se estilhaça em mini-vórtices.'],
        ],
    },
    estase: {
        granada: [
            ['Glacial', 'Congela e ergue blocos de cristal que mudam o mapa por um tempo.'],
            ['Frio Constante', 'Nevasca prolongada que causa dano lento e derruba escudos.'],
            ['Campo Crepuscular', 'Esfera gélida que puxa e desacelera até congelar por completo.'],
            ['Congelante', 'Converte energia vital e movimento em cristal no contato.'],
            ['Cristalização', 'Armadilha que encapsula o alvo com lâminas de cristal vindas do teto e das paredes.'],
            ['Estilhaço de Gelo', 'O impacto cega com fragmentos pontudos de cristal.'],
            ['Retardo', 'Trava os ataques físicos e mecânicos do alvo, prendendo-o na posição (Estase da Força).'],
            ['Prisão Rígida', 'Linhas de cristal frio que fecham um quadrante em volta da ameaça.'],
        ],
        corpo: [
            ['Golpe Congelante', 'Braços viram um aríete glacial: encontrão no tórax que cristaliza aos poucos.'],
            ['Shuriken de Gelo', 'Par de estrelas de zero absoluto teleguiadas que deixam o alvo lento.'],
            ['Lança de Estase', 'Lança de condensação para arremesso longo que congela e empala.'],
            ['Soco Despedaçador', 'Soco feito para destruir alvos (e gelo) já cristalizados.'],
            ['Corte de Cristal', 'Lâmina serrilhada no antebraço que corta defesas e quebra equipamento.'],
            ['Palma Fria', 'Toque que trava as juntas: o alvo não consegue pular nem esquivar.'],
            ['Toque do Inverno', 'Toque no pescoço que suspende o ritmo do corpo, sem gelo (Morichro).'],
            ['Esmagamento Glacial', 'Queda destrutiva que explode estilhaços e quebra paredes e granadas de gelo.'],
        ],
        defensiva: [
            ['Barreira de Cristal', 'Muralha de cristal do chão que congela quem toca e absorve tiros.'],
            ['Suspensão Biológica', 'Cristaliza o próprio corpo: intocável e sem agir, recuperando a vida.'],
            ['Esquiva Lenta', 'Patinação perfeita que deixa trilhas cortantes para trás.'],
            ['Parede de Gelo', 'Bloqueio lateral instantâneo de estase fina.'],
        ],
        ultimate: [
            ['Tormenta de Cristal', 'Duas foices de geada: o encontro delas gera um tornado gélido que caça alvos.'],
            ['Tremor Glacial', 'Braços colossais blindados abrem fissuras congeladas que estilhaçam hordas.'],
            ['Bastião de Gelo', 'Fortaleza de gelo astronômica que bloqueia exércitos.'],
            ['Lança Zero', 'Projétil meteórico de zero absoluto, perfurante e letal para chefes.'],
            ['Zona de Êxtase Absoluto', 'Paralisa o tempo numa área: inimigos, explosões, mísseis e lasers param (Estase da Força extrema).'],
            ['Fúria do Inverno', 'Flutua com um bastão glacial: orbes que paralisam e uma segunda onda que tritura.'],
        ],
    },
    filamento: {
        granada: [
            ['Gancho', 'Corda elástica de energia para se puxar e cruzar abismos.'],
            ['Suspensão', 'Amarra o alvo de cabeça para baixo no ar, vulnerável.'],
            ['Fios', 'Projéteis verdes que caçam inimigos em fuga.'],
            ['Tecelã', 'Cria sentinelas de filamento que perseguem e explodem nos alvos.'],
            ['Nós', 'Laços que prendem braços e ombros do inimigo.'],
            ['Emaranhado', 'Fios na área deixam movimento e tiros dos inimigos mais lentos.'],
            ['Conexão', 'Liga dois alvos: o dano de um é repetido no outro.'],
            ['Trama Sensorial', 'Lê a área: marcas antigas, ecos de sentimentos, fantasmas e esconderijos (Psicometria).'],
        ],
        corpo: [
            ['Agulha Encadeada', 'Agulhas verdes que entrelaçam ou puxam os inimigos.'],
            ['Lâmina de Fio', 'Adagas de malha verde que cortam de longe num aceno.'],
            ['Golpe de Gancho', 'Soco puxado por uma corda ancorada, em colisão violenta.'],
            ['Corte de Trama', 'Onda de fios cortantes que rasteja pelo chão até o grupo inimigo.'],
            ['Chicote de Fio', 'Cordão longo e afiado num giro de pulso.'],
            ['Desvendar Físico', 'Golpe que desfaz o alvo em fios, até a Força Viva dele.'],
            ['Toque Psicométrico', 'Prevê a reação do oponente e anula a defesa dele no toque (Sondar a Mente).'],
            ['Punhal de Filamento', 'Dardo minúsculo que passa pelas armaduras e atinge os nervos.'],
        ],
        defensiva: [
            ['Barreira Tecida', 'Esfera de fios compactos contra choques físicos.'],
            ['Ilusão de Cópia', 'Deixa uma cópia perfeita para atrair os tiros (Duplicata).'],
            ['Evasão Suspensa', 'Sobe e fica pendurado por cordas invisíveis, longe dos tiros.'],
            ['Armadura de Fios', 'Placa viva de fios sobre a roupa que absorve impactos.'],
        ],
        ultimate: [
            ['Frenesi do Tecelão', 'Lâminas de trama nos braços e costas que fatiam tudo em velocidade insana.'],
            ['Seda Cortante', 'Arpão de fios para balançar e fatiar em sequência, puxando chefes.'],
            ['Tempestade de Agulhas', 'Do alto, centenas de dardos que viram lanças e caçadores de fio.'],
            ['Dominador de Mentes', 'Prende a mente de vários chefes e os vira contra o próprio lado (Teia de Controle extrema).'],
            ['Marionetista das Sombras', 'Cinco ou seis cópias sólidas que atacam juntas (Duplicata múltipla).'],
            ['Trama do Destino', 'Liga a consciência do grupo: uma defesa e esquiva sincronizadas para todos.'],
        ],
    },
    macula: {
        granada: [
            ['Parasita', 'Gruda no alvo e drena a vida dele para o usuário.'],
            ['Sangue-Água', 'Poça espessa que retarda e corrói quem pisa.'],
            ['Raiz', 'Raízes translúcidas que prendem os pés ao chão.'],
            ['Tóxica', 'Gás que enfraquece as defesas biológicas da área.'],
            ['Corrupção', 'Área de energia sombria que enlouquece quem tem vontade fraca.'],
            ['Sanguessuga', 'Dano explosivo que cura os aliados das Trevas com a vida roubada.'],
            ['Peste', 'Infecção que salta entre inimigos próximos.'],
            ['Sangramento', 'Cortes que escorrem energia vital sem parar.'],
        ],
        corpo: [
            ['Toque Drenante', 'Agarrão que suga a força vital pela pele.'],
            ['Golpe de Raiz Orgânica', 'Soco que projeta farpas vivas através da armadura.'],
            ['Garra Maculada', 'Mãos de energia preta que causam necrose no corte.'],
            ['Lâmina Sanguinária', 'Katana de raízes que suga a vida no impacto.'],
            ['Infecção Mecânica', 'Soco que corrompe e trava droides e sistemas.'],
            ['Soco Viscoso', 'Resíduo vermelho que diminui o dano que o alvo causa.'],
            ['Corte Parasítico', 'Instala um parasita etéreo no inimigo.'],
            ['Impacto Viral', 'Golpe no chão que espalha fraqueza em cone.'],
        ],
        defensiva: [
            ['Barreira de Raízes Negras', 'Muralha viva de raízes que bloqueia ataques.'],
            ['Absorção Vital', 'O próximo dano recebido vira cura.'],
            ['Esquiva Pútrida', 'O corpo vira fluido por um instante para evitar ataques.'],
            ['Casulo de Sangue-Água', 'Bolha inquebrável que cura rápido, mas impede o movimento.'],
        ],
        ultimate: [
            ['Árvore da Morte', 'Árvore de raízes que drena todos na arena ao mesmo tempo.'],
            ['Avatar da Praga', 'Conduíte de sangue-água: cura aliados e definha inimigos só com a presença.'],
            ['Rio Sanguinário', 'Feixe massivo de energia vital corrompida que varre o campo.'],
        ],
    },
    umbra: {
        granada: [
            ['Aço Negro', 'Estilhaços de metal fosco que perfuram e anulam escudos.'],
            ['Pressão', 'Aumenta a gravidade e esmaga os inimigos contra o piso.'],
            ['Horizonte de Eventos', 'Micro-núcleo que puxa disparos e inimigos antes de explodir.'],
            ['Eclipse', 'Cúpula de escuridão que bloqueia visão, som e luz.'],
            ['Esmagadora', 'Colapsa a armadura do alvo sobre o próprio corpo.'],
            ['Matéria Escura', 'Explosão silenciosa que desintegra a matéria.'],
            ['Colapso', 'Suga o ar e a poeira da área antes de explodir.'],
            ['Ausência de Luz', 'Apaga luzes, sensores e visores inimigos num raio vasto.'],
        ],
        corpo: [
            ['Corte do Horizonte', 'Golpe que distorce espaço e luz ao redor da mão.'],
            ['Estocada de Aço Negro', 'Braço de aço fosco para um golpe pesado.'],
            ['Soco de Massa', 'O peso do golpe aumenta mil vezes no impacto.'],
            ['Enforcamento Umbral', 'Levita e sufoca um inimigo próximo.'],
            ['Toque da Penumbra', 'Um toque que cega e apaga os sentidos.'],
            ['Impacto Gravitacional', 'Pisão que lança os inimigos próximos para o ar.'],
            ['Golpe de Densidade', 'Impacto lento e indefensável que ignora bloqueios.'],
            ['Investida Obscura', 'Ataque de ombro envolto em anomalias espaciais.'],
        ],
        defensiva: [
            ['Parede de Aço Fosco', 'Escudo negro que absorve impactos cinéticos.'],
            ['Escudo Absorvedor de Luz', 'Aura que engole dano de energia e ganha resistência.'],
            ['Esquiva Densa', 'Teleporte curto em que a luz do usuário é sugada.'],
            ['Barreira de Colapso Absoluto', 'Campo esférico que repele a gravidade.'],
        ],
        ultimate: [
            ['Esfera de Destruição', 'Orbe opressora que oblitera tudo no raio.'],
            ['Tempestade de Umbra', 'Redemoinho de detritos e distorções esmagadoras.'],
            ['Lâmina Singular', 'Katana com um buraco negro na tsuba que corta a realidade.'],
        ],
    },
    fratura: {
        granada: [
            ['Vidro Estilhaçado', 'Chuva de fragmentos translúcidos afiados.'],
            ['Fragmentação Espacial', 'Divide o impacto em várias detonações geométricas.'],
            ['Orbe Vermelho', 'Núcleo escarlate que pulsa dano em ondas sonoras.'],
            ['Geométrica', 'Prende o alvo numa prisão de ângulos cortantes.'],
            ['Trauma', 'Dano psicológico que atordoa e confunde a mira.'],
            ['Cortante', 'Armadilha de lâminas invisíveis de Força.'],
            ['Pesadelo', 'Alucinações que fazem o inimigo atacar os aliados.'],
            ['Ruptura Espacial', 'Microfenda que puxa o inimigo para bordas afiadas no espaço.'],
        ],
        corpo: [
            ['Corte Translúcido', 'Fatia o ar como vidro sólido.'],
            ['Estocada de Vidro', 'Lâmina pontiaguda quase invisível.'],
            ['Lança Sombria', 'Dardo geométrico para finalizações.'],
            ['Olhar Mortal', 'Dor psíquica concentrada a curtíssima distância.'],
            ['Golpe Estilhaçado', 'O soco quebra o ar em lascas cortantes.'],
            ['Impacto Geométrico', 'Deixa uma cicatriz poligonal na armadura.'],
            ['Soco Invisível', 'O corte acontece antes de o soco terminar.'],
            ['Fenda Menor', 'Rasga o espaço e deixa um rastro letal.'],
        ],
        defensiva: [
            ['Escudo Estilhaçado', 'Ao receber dano, reflete lascas no agressor.'],
            ['Esquiva Geométrica', 'Move-se quebrando espelhos de ar invisíveis.'],
            ['Barreira de Vidro Translúcido', 'Bloqueio no tempo certo que cega o oponente.'],
            ['Reflexo Quebrado', 'Ilusão fragmentada de si para atrair os ataques.'],
        ],
        ultimate: [
            ['Grito de Fratura', 'Onda sonora caótica que desintegra estruturas, mentes e matéria.'],
            ['Chuva de Vidro', 'Estilhaça o "teto" da arena em lanças gigantes de espaço rachado.'],
            ['Cisão da Realidade', 'Fenda massiva que corta o campo ao meio e aniquila quem tocar.'],
        ],
    },
    estigma: {
        granada: [
            ['Rúnica', 'Runa invisível no solo que detona por aproximação.'],
            ['Infinito', 'Símbolo do infinito no ar que acerta e queima duas vezes.'],
            ['Quarto Selo', 'Quatro batidas no alvo; na quarta, detonação letal.'],
            ['Grimório', 'Selo dourado que silencia magias e habilidades.'],
            ['Roubo de Memória', 'Drena energia (ou a barra de ultimate) dos atingidos.'],
            ['Seladora', 'Anéis dourados rúnicos que prendem as pernas.'],
            ['Marca Customizada', 'Símbolo na testa que zera as resistências do alvo contra aliados.'],
            ['Ritualística', 'Poça negra com marcas que incineram os espíritos.'],
        ],
        corpo: [
            ['Marcação Simbólica', 'Runa brilhante que deixa rastrear o alvo através de paredes.'],
            ['Corte Rúnico', 'Lâmina de textos antigos superaquecidos.'],
            ['Soco do Infinito', 'O impacto se repete e fere uma segunda vez.'],
            ['Toque do Quatro', 'Quatro toques de pressão; o quarto paralisa o sistema nervoso.'],
            ['Golpe Espectral', 'Atravessa a armadura e atinge a essência.'],
            ['Drenagem de Mente', 'Arranca memórias e revela a posição de inimigos.'],
            ['Toque do Grimório', 'Folhas negras giratórias que cortam de perto.'],
            ['Selo Profano', 'Emblema no peito que explode se o alvo tentar se curar.'],
        ],
        defensiva: [
            ['Barreira do Infinito', 'Projéteis que entram saem de volta para o atirador.'],
            ['Esquiva Espectral', 'Vira fumaça rúnica para se reposicionar na hora.'],
            ['Armadura Rúnica Negra', 'Inscrições que anulam o próximo dano fatal.'],
            ['Caminhada de Essência', 'Sai do corpo como espírito para se mover sem ser visto.'],
        ],
        ultimate: [
            ['Bomba de Pensamento', 'Ritual de almas que oblitera tudo num círculo perfeito negro e dourado.'],
            ['Transferência Obscura', 'Passa a essência para um corpo recém-abatido e renasce numa explosão.'],
            ['Julgamento do Grimório Dourado', 'Tomo negro com o símbolo quatro que dispara feixes dourados pela arena.'],
        ],
    },
    corrosao: {
        granada: [
            ['Ácida', 'Líquido radioativo que derrete o solo.'],
            ['Fumaça Tóxica', 'Névoa amarela que sufoca, cega e fere com o tempo.'],
            ['Oxidação Acelerada', 'Trava armas mecânicas e blasters no raio.'],
            ['Derretimento', 'Explosão química que vaporiza escudos de energia.'],
            ['Cáustica', 'Gruda na armadura e entra em combustão antes de detonar.'],
            ['Ferrugem', 'Poeira que dobra o dano físico recebido por um tempo.'],
            ['Decaimento', 'Aura em que o dano sofrido cresce a cada momento lá dentro.'],
            ['Plasmática', 'Detonação doentia que queima retinas e degrada a pele.'],
        ],
        corpo: [
            ['Soco Enferrujado', 'Oxida e reduz para sempre a proteção da armadura atingida.'],
            ['Corte Ácido', 'Adaga cáustica que derrete a carne aos poucos.'],
            ['Toque de Entropia', 'Envelhecimento celular acelerado no ponto tocado.'],
            ['Estocada Cáustica', 'Perfura os metais mais duros pela corrosão.'],
            ['Golpe Descascante', 'Arranca camadas de defesa mágica e escudos temporários.'],
            ['Garra Tóxica', 'Rasgo que injeta Força venenosa no sangue.'],
            ['Impacto Corrosivo', 'Micro-explosão tóxica à frente.'],
            ['Lâmina Derretida', 'Arco de calor químico que pinga metal líquido.'],
        ],
        defensiva: [
            ['Escudo de Névoa Cáustica', 'Véu que dissolve os projéteis antes de chegarem.'],
            ['Esquiva Dissolvida', 'Derrete numa poça química por um instante.'],
            ['Barreira de Ferrugem', 'Bloqueio que corrói quem bate de perto.'],
            ['Armadura Corrosiva', 'Camada ácida: quem ataca de perto se queima.'],
        ],
        ultimate: [
            ['Chuva Ácida', 'Temporal que corrói inimigos e estruturas.'],
            ['Nuvem de Entropia', 'O corpo vira um tornado químico pilotável.'],
            ['Maelstrom de Oxidação', 'Onda de choque que reduz a pó escudos, armaduras e defesas mecânicas.'],
        ],
    },
};

const normalizarCusto = (c) => (c === null || c === undefined ? null : Array.isArray(c) ? faixa(c[0], c[1]) : faixa(c));

function montarCatalogo() {
    const lista = [];
    const vistos = new Set();
    const adicionar = (t) => {
        let id = t.id;
        for (let n = 2; vistos.has(id); n += 1) id = `${t.id}-${n}`; // mesmo nome em lugares diferentes (ex.: Bomba de Pensamento)
        vistos.add(id);
        lista.push({ ...t, id });
    };
    [['luz', LADO_LUZ], ['sombrio', LADO_SOMBRIO], ['neutro', LADO_NEUTRO]].forEach(([lado, itens]) => {
        itens.forEach(([nome, original, custo, descricao]) => adicionar({ id: IDS_FIXOS[nome] || `${lado}-${slug(nome)}`, nome, original, lado, familia: null, categoria: 'tecnica', custo: normalizarCusto(custo), descricao }));
    });
    FAMILIAS_FORCA.forEach((fam) => {
        const grupos = FAMILIAS[fam.id] || {};
        Object.keys(CUSTO_PADRAO_FAMILIA).forEach((categoria) => {
            (grupos[categoria] || []).forEach(([nome, descricao]) => adicionar({ id: `${fam.id}-${slug(nome)}`, nome, original: '', lado: fam.lado, familia: fam.id, categoria, custo: faixa(CUSTO_PADRAO_FAMILIA[categoria]), descricao }));
        });
    });
    return Object.freeze(lista.map(Object.freeze));
}

export const CATALOGO_FORCA = montarCatalogo();
const POR_ID = Object.fromEntries(CATALOGO_FORCA.map(t => [t.id, t]));
export const tecnicaDaForca = (id) => (Object.prototype.hasOwnProperty.call(POR_ID, id) ? POR_ID[id] : null);
export const familiaDaForca = (id) => FAMILIAS_FORCA.find(f => f.id === id) || null;
export const ladoDaForca = (id) => LADOS_FORCA.find(l => l.id === id) || null;
export const categoriaDaForca = (id) => CATEGORIAS_FORCA.find(c => c.id === id) || null;
