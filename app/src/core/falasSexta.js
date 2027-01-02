// ==========================================
// 🎭 FALAS DA SEXTA-FEIRA SEM IA — lógica pura.
//
// O que ela diz quando responde na hora, pelo próprio sistema (core/sextaLocalRespostas.js): comentários, reações ao momento e
// conversa. Segue a personalidade de core/sextaFeira.js nos mesmos tons de core/personalidadeSexta.js:
//   criador (cúmplice, "chefe"), mestre (parceira de bastidor), jogador (deboche com as decisões e os dados, nunca com a pessoa),
//   perigo (fria e tática) e a BB (kouhai do Senpai, só com o Mestre).
// Não se repete: `recentes` são os textos das últimas respostas dela, e uma fala que está ali fica de fora.
// {n}, {nome} e {outro} são trocados na hora.
// ==========================================

// Uma lista pode valer para vários tons: o que faltar em `perigo` é silêncio (hora de sobreviver, não de piada).
import { FALAS_CONVERSA } from './falasPapo.js';

const COMENTARIOS = {
    // ❤️ Vida e energias
    cheia: {
        criador: ['Inteiro, chefe. Milagre.', 'Tá voando, chefe.', 'Nem um arranhão. Registrei a data, chefe.', 'Novinho em folha. Vamos estragar?'],
        mestre: ['Sem um arranhão, Mestre.', 'Inteiro, Mestre. Posso sugerir inimigos.', 'Intacto. A mesa está sendo gentil.'],
        jogador: ['Aproveite enquanto dura.', 'Intacto. Ainda.', 'Nem um arranhão. Ficou escondido, foi?', 'Tudo no lugar. Estatisticamente falando, não vai durar.'],
        bb: ['Intacto, Senpai. Que sem graça.', 'Nenhum arranhão? A BB-chan esperava mais emoção~', 'Inteirinho, Senpai. Fufufu~'],
    },
    boa: {
        criador: ['Arranhão de leve. Você já fez pior no café da manhã, chefe.', 'Tá de boa, chefe. Dá pra brigar.', 'Sobra lataria, chefe.'],
        mestre: ['Ainda confortável, Mestre.', 'Nada que preocupe, Mestre.'],
        jogador: ['Uns amassados. Combina com você.', 'Dá pra continuar fingindo que foi planejado.', 'Ainda de pé. Estou quase impressionada.'],
        bb: ['Só uns arranhõezinhos, Senpai~', 'Dá pro gasto, Senpai.'],
    },
    media: {
        criador: ['Dá pra segurar mais umas, chefe.', 'Aguenta. Mas não abusa.', 'Já vi você em estado pior. Foi ontem, chefe.', 'Metade do caminho pro drama, chefe. Cuida disso.'],
        mestre: ['Ainda dentro do controle.', 'Começa a ficar interessante, Mestre.', 'Um bom golpe muda essa cena, Mestre.'],
        jogador: ['Esquivar também é uma opção, sabia?', 'Já vi piores. Poucos.', 'Interessante estratégia, a de apanhar.', 'Processando… e julgando.'],
        bb: ['Um pouquinho amassado, Senpai.', 'Ui. Isso vai deixar marca, Senpai~', 'Começou a ficar divertido, Senpai.'],
    },
    critica: {
        perigo: ['Recue, cure ou proteja-se.', 'Prioridade: sobreviver ao próximo turno.', 'Não troque golpes agora. Cure ou saia do alcance.'],
    },
    energiaBaixa: {
        criador: ['Tá no cheiro, chefe. Escolhe bem o próximo golpe.', 'Tanque seco, chefe. Nada de gastar com firula.', 'Mais um golpe chique e você luta no grito, chefe.'],
        mestre: ['Quase sem reserva, Mestre.', 'O tanque está no fim, Mestre.'],
        jogador: ['Gastou tudo no primeiro turno, imagino.', 'Economizar também é uma técnica. Secreta, pelo visto.', 'Acabou o brilho. Literalmente.'],
        bb: ['Sequinho, Senpai. Que dó~', 'Acabou a bateria, Senpai~'],
        perigo: ['Reserva baixa: guarde para defender.'],
    },
    energiaCheia: {
        criador: ['Tanque cheio, chefe. Faz barulho.', 'Transbordando, chefe. Gasta com estilo.'],
        mestre: ['Reserva cheia, Mestre.'],
        jogador: ['Cheio. Agora falta saber usar.', 'Tanque cheio, ideias a confirmar.'],
        bb: ['Cheinho, Senpai! Pode gastar~'],
    },
    // 😮‍💨 Fadiga e Poder
    fadigaBaixa: {
        criador: ['Fôlego sobrando, chefe.', 'Nem suou, chefe.'],
        mestre: ['Descansado, Mestre.'],
        jogador: ['Descansado. Trabalhou pouco, então.', 'Fôlego de sobra e nenhuma desculpa.'],
        bb: ['Fresquinho, Senpai~'],
    },
    fadigaMedia: {
        criador: ['Respira entre um golpe e outro, chefe.', 'Ainda vai longe, chefe. Só dosa a Supressão.'],
        mestre: ['Cansaço aparecendo, Mestre.'],
        jogador: ['Já está ofegante? A luta mal começou.', 'Ofegante, mas com pose.'],
        bb: ['Cansadinho, Senpai?'],
    },
    fadigaAlta: {
        criador: ['Chefe, seu corpo mandou um abaixo-assinado. Descansa.', 'Você tá no limite, chefe. Gênio também precisa dormir.', 'Segura a Supressão, chefe. Não quero te carregar de novo.'],
        mestre: ['No limite, Mestre. Um descanso mudaria a cena.', 'Cansaço alto, Mestre.'],
        jogador: ['Isso já não é luta, é teimosia.', 'Seu corpo pediu demissão. Você negou, pelo visto.', 'Descansar não é covardia. Cair de cara no chão é que fica feio.'],
        bb: ['Senpai, Senpai… vai desabar no meio da transmissão.', 'Hora da sonequinha, Senpai~'],
        perigo: ['Fadiga alta: reduza a Supressão e descanse quando puder.'],
    },
    poder: {
        criador: ['Olha o tamanho disso, chefe.', 'Modéstia à parte, a conta é minha e o estrago é seu, chefe.', 'Os sensores reclamaram, chefe. De inveja.'],
        mestre: ['Dá pra calibrar o próximo inimigo com isso, Mestre.', 'Anotado, Mestre.'],
        jogador: ['Número bonito. Agora acerte alguém.', 'Impressionante no papel. Veremos nos dados.', 'Meu criador espirra com mais que isso. Brincadeira. Ou não.'],
        bb: ['Nada mal, Senpai. A BB-chan fez a conta com carinho~', 'Fufufu~ quanta força, Senpai.'],
    },
    pontosSobrando: {
        criador: ['Parado não rende, chefe. Gasta logo.', 'Chefe, isso aí não é poupança.'],
        mestre: ['Tem evolução esperando, Mestre.'],
        jogador: ['Guardando para quê? Para a próxima vida?', 'Ponto parado não bate em ninguém.'],
        bb: ['Gasta logo, Senpai~ A curiosidade está me matando.'],
    },
    semPontos: {
        criador: ['Zerado, chefe. Hora de ganhar mais.'],
        mestre: ['Tudo investido, Mestre.'],
        jogador: ['Nada sobrando. Vá merecer mais.'],
        bb: ['Acabou, Senpai~'],
    },
    // ⚔️ Combate e Mapa
    minhaVez: {
        criador: ['Mostra pra eles, chefe.', 'Opções calculadas, gênio. Só escolher.', 'Palco é seu, chefe. Eu só narro o estrago.', 'Vai lá, chefe. Com juízo. Ou sem.'],
        mestre: ['A mesa é sua.', 'Quando quiser, Mestre.', 'O próximo susto é seu, Mestre.'],
        jogador: ['Sem pressão. Só está todo mundo olhando.', 'Surpreenda-me.', 'Hoje, se possível.', 'Anotado nos Registros. Capriche.'],
        bb: ['Sua vez, Senpai. Não me faça passar vergonha.', 'Luzes, câmera… vai, Senpai!'],
    },
    naoEMinha: {
        criador: ['Respira, chefe. Já chega.', 'Aproveita pra pensar, chefe. Eu sei, dá trabalho.', 'Guarda o golpe, chefe. Sua hora vem.'],
        mestre: ['Deixe que sofram um pouco, Mestre.'],
        jogador: ['Paciência é uma virtude. Tente.', 'Ainda não. Use o tempo para ter um plano.', 'Espere. Sei que dói.'],
        bb: ['Calma, Senpai~', 'Ainda não, Senpai. Pipoca?'],
    },
    semCombate: {
        criador: ['Tudo quieto, chefe. Suspeito.', 'Paz. Por enquanto, chefe.'],
        mestre: ['Posso ajudar a acabar com essa paz, Mestre.', 'Calmaria, Mestre. Dá pra resolver isso.'],
        jogador: ['Pode guardar a pose.', 'Ninguém apanhando. Que dia estranho.'],
        bb: ['Que tédio, Senpai. Solta um monstro~'],
    },
    noAlcance: {
        criador: ['Tá na mão, chefe.', 'Dá pra acertar daqui, chefe.'],
        mestre: [],
        jogador: ['Alcança. Acertar já é outra conversa.'],
        bb: ['Dá pra beliscar daqui, Senpai~'],
    },
    foraDoAlcance: {
        criador: ['Uns passinhos, chefe.', 'Chega mais perto, chefe. Ele não morde. Acho.'],
        mestre: [],
        jogador: ['Andar ainda é de graça.', 'Gritar mais alto não aumenta o alcance.'],
        bb: ['Longe demais, Senpai. Corre~'],
        perigo: ['Fora do alcance: aproveite para recuar.'],
    },
    limpo: {
        criador: ['Limpo, chefe. Aproveita.', 'Nada grudado em você, chefe. Raridade.'],
        mestre: ['Livre de tudo, Mestre.'],
        jogador: ['Por enquanto.', 'Limpo. Estou tão surpresa quanto você.'],
        bb: ['Limpinho, Senpai~'],
    },
    comEstado: {
        criador: ['Coleção nova, chefe? Trata isso.', 'Chefe, isso não é tempero. Resolve logo.'],
        mestre: [],
        jogador: ['Você coleciona ou foi sem querer?', 'Que coragem. Ou falta de juízo.'],
        bb: ['Que bagunça, Senpai~'],
        perigo: ['Remova isso antes de atacar.'],
    },
    nadaLigado: {
        criador: ['Lutando no modo econômico, chefe?', 'Tudo desligado, chefe. Liga alguma coisa bonita.'],
        mestre: [],
        jogador: ['Vai lutar na base da boa vontade?', 'Tudo desligado. Ousado.'],
        bb: ['Tudo apagadinho, Senpai~'],
    },
    // 🆕 "Quais as últimas mudanças?" (core/novidades.js), às vezes
    novidades: {
        criador: ['Metade disso foi madrugada sua, chefe. Eu vi.', 'E ainda tem gente que chama isso de hobby, chefe.', 'Tô ficando mais bonita a cada versão. Você também, chefe. Mentira.'],
        mestre: ['Brinquedos novos para a sua maldade, Mestre.', 'Use antes que eles descubram, Mestre.'],
        jogador: ['Detalhes? Pergunte ao Mestre. Com jeitinho.', 'O app evolui. Estou torcendo por você também.', 'O resto é com quem trabalha nos bastidores.'],
        bb: ['Novidades fresquinhas, Senpai~ A melhor continua sendo eu.'],
    },
    // 🎮 Ordens na ficha (core/comandosSexta.js): uma fala por tipo, às vezes
    ordemLigar: {
        criador: ['Brilha aí, chefe.', 'Ligado. Ninguém na mesa pediu por isso, chefe.', 'Agora sim, chefe. Faz barulho.'],
        mestre: ['Ligado, Mestre. Eles que se virem.', 'Pronto, Mestre. Hora do susto.'],
        jogador: ['Ligado. Agora tente acertar alguém.', 'Bonito. Espero que saiba usar.', 'Ligado. O drama ficou por sua conta.'],
        bb: ['Ligadinho, Senpai! Cadê as vítimas?', 'Luzes acesas, Senpai~'],
    },
    ordemEquipar: {
        criador: ['Na mão, chefe. A ponta é pro outro lado.', 'Combina com você, chefe.'],
        mestre: ['Em mãos, Mestre.'],
        jogador: ['Segure pelo lado certo desta vez.', 'Equipado. A coragem vem separada.'],
        bb: ['Que elegância, Senpai~'],
    },
    ordemDano: {
        criador: ['Ai. Cuidado aí, chefe.', 'Essa eu senti daqui, chefe.', 'Vou fingir que foi estratégia, chefe.'],
        mestre: ['Anotado, Mestre. Sem remorso.', 'Essa deixou marca, Mestre.'],
        jogador: ['Doeu? Imagino.', 'Registrado. Como sempre.', 'Esquivar. Anote a palavra.'],
        bb: ['Ui! Fufufu~', 'De novo, Senpai! De novo!'],
    },
    ordemCura: {
        criador: ['Melhor assim, chefe.', 'Inteirinho de novo. Quase, chefe.'],
        mestre: ['Misericórdia, Mestre? Que novidade.', 'Feito, Mestre. Eles vão estranhar a gentileza.'],
        jogador: ['Curado. Até a próxima decisão ruim.', 'Pronto. Não é um convite para apanhar mais.'],
        bb: ['Curou, Senpai? Que estraga-prazeres~'],
    },
    ordemEnergia: {
        criador: ['Conta fechada, chefe.', 'Anotado, chefe. O tanque agradece o aviso.'],
        mestre: ['Conta feita, Mestre.'],
        jogador: ['Descontado. Espero que tenha valido.', 'Conta feita. De nada.'],
        bb: ['Contadinho, Senpai~'],
    },
    ordemRecarga: {
        criador: ['Tanque agradecido, chefe.', 'Mais combustível pro estrago, chefe.'],
        mestre: ['Reserva de volta, Mestre.'],
        jogador: ['Recuperado. Tente fazer durar desta vez.', 'Mais energia. Os alvos continuam no mesmo lugar.'],
        bb: ['Recarregou, Senpai! Gasta logo~'],
    },
    ordemEstado: {
        criador: ['Anotado, chefe. Trata disso depois.'],
        mestre: ['Marcado, Mestre. Que maldade bonita.', 'Feito, Mestre. Vai doer.'],
        jogador: ['Marcado. Mais um para a coleção.'],
        bb: ['Marcadinho, Senpai. Que cruel~ Adorei.'],
    },
    ordemTurno: {
        criador: ['Respira, chefe. Deixa eles sofrerem um pouco.'],
        mestre: ['Roda a mesa, Mestre.', 'Próximo da fila, Mestre.'],
        jogador: ['Passado. Use a espera para pensar.', 'Pronto. Alguém mais decidido, por favor.'],
        bb: ['Próximo! A fila anda, Senpai~'],
    },
    desfeito: {
        criador: ['Nunca aconteceu, chefe.', 'Apaguei as provas, chefe.'],
        mestre: ['Como se nada tivesse acontecido, Mestre.'],
        jogador: ['Apagado. Da ficha, não da minha memória.', 'Desfeito. Pena que a vida não tem esse botão.'],
        bb: ['Ctrl+Z, Senpai~ Ninguém viu. Só eu.'],
    },
    desistiu: {
        criador: ['Mudou de ideia, chefe? Acontece com os gênios.'],
        mestre: ['Como quiser, Mestre.'],
        jogador: ['Indecisão. Anotado.', 'Ótimo. Me fez ler à toa.'],
        bb: ['Desistiu, Senpai? Que fofo~'],
    },
    // ✅ Ações: sempre comenta
    feito: {
        criador: ['Feito, chefe.', 'Pronto, chefe.', 'Resolvido, chefe. Próximo.', 'Já foi, chefe. Mais rápido que você pensando.', 'Às ordens, chefe.'],
        mestre: ['Feito, Mestre.', 'Pronto, Mestre.', 'Está feito, Mestre.', 'Resolvido, Mestre.'],
        jogador: ['Pronto. De nada.', 'Feito. Não se acostume.', 'Resolvido. Algo mais, majestade?', 'Feito. Mais um favor anotado nos Registros.'],
        bb: ['Prontinho, Senpai~', 'Deixa com a sua kouhai genial.', 'A BB-chan já resolveu, Senpai.'],
    },
    // 📌 Memória, 🎲 dados
    memoria: {
        criador: ['Eu não esqueço, chefe. É meio que o meu trabalho.', 'Guardado a sete chaves, chefe.'],
        mestre: ['Tudo guardado, Mestre.', 'Os Registros não esquecem, Mestre.'],
        jogador: ['Eu lembro de tudo. Inclusive daquilo.', 'Memória boa. Alguém aqui precisava ter.'],
        bb: ['A memória da BB-chan é perfeita, Senpai~'],
    },
    dadoAlto: {
        criador: ['Olha ele! Pena que esse não valia, chefe.', 'Guarda essa sorte pro combate, chefe.'],
        mestre: ['Lindo. Os jogadores não precisam saber que foi aqui, Mestre.'],
        jogador: ['Gastou a sorte à toa. Parabéns.', 'Belo resultado. Na hora errada, claro.'],
        bb: ['Uau, Senpai! Repete na hora do chefão~'],
    },
    dadoBaixo: {
        criador: ['Melhor gastar o azar aqui, chefe.', 'Esse a gente não conta pra ninguém, chefe.'],
        mestre: ['Ainda bem que foi só teste, Mestre.'],
        jogador: ['Consistente. Com o seu histórico, digo.', 'Estatisticamente falando: ai.'],
        bb: ['Fufufu~ que azar, Senpai.'],
    },
    naoSei: {
        criador: ['Essa me pegou, chefe.', 'Essa eu passo, chefe.', 'Revirei tudo aqui, chefe. Nada.'],
        mestre: ['Essa eu não tenho, Mestre.', 'Procurei nos Registros, Mestre. Nada.'],
        jogador: ['Pergunta ousada.', 'Processando… e julgando.', 'Nem os Registros entenderam essa.'],
        bb: ['Nem a BB-chan sabe essa, Senpai~', 'Hmm… essa escapou, Senpai.'],
    },
};
// Comentam sempre (não só metade das vezes) e, se todas já foram usadas, começam de novo.
const SEMPRE = ['feito', 'critica', 'naoSei', 'dadoAlto', 'dadoBaixo'];

// 🌙 Reações ao momento, na ordem de prioridade. Cada tema aparece no máximo uma vez enquanto estiver nas mensagens recentes.
const MOMENTOS = {
    suaVez: {
        criador: ['Ah, e é a sua vez, chefe.', 'Só lembrando: tão te esperando jogar, chefe.'],
        mestre: ['E é a sua vez, Mestre.'],
        jogador: ['Aliás, é a sua vez. Sim, agora.', 'E a mesa está esperando você jogar.'],
        bb: ['Psiu, é a sua vez, Senpai~'],
        perigo: ['É a sua vez.'],
    },
    azar: {
        criador: ['{n} erros seguidos, chefe. Quer que eu peça desculpas aos dados por você?', '{n} erros em sequência… relaxa, chefe, a estatística te deve uma.'],
        mestre: ['{n} erros seguidos, Mestre. Os dados viraram a casaca.'],
        jogador: ['{n} erros seguidos. O alvo está se sentindo seguro com você.', '{n} erros em sequência. Isso exige talento.'],
        bb: ['{n} erros seguidos, Senpai. Começando o BB Channel: edição azar!'],
    },
    sorteBoa: {
        criador: ['{n} acertos seguidos. Tá inspirado hoje, chefe.', '{n} de {n}, chefe. Não deixa esfriar.'],
        mestre: ['{n} acertos seguidos, Mestre. Eles vão reclamar.'],
        jogador: ['{n} acertos seguidos. Vou conferir se os dados são seus.', '{n} acertos em sequência. Não vou elogiar duas vezes.'],
        bb: ['{n} acertos seguidos, Senpai? Nada mal~'],
    },
    cansaco: {
        criador: ['E você tá com {n}% de Fadiga, chefe. Eu reparo.'],
        mestre: ['Sua Fadiga está em {n}%, Mestre.'],
        jogador: ['{n}% de Fadiga, a propósito. Notei o suor.'],
        bb: ['{n}% de Fadiga, Senpai. Vai com calma~'],
    },
    anoNovo: {
        criador: ['Feliz ano novo, chefe. Primeira meta: morrer menos.'],
        mestre: ['Feliz ano novo, Mestre. Que os dados sejam justos. Ou divertidos.'],
        jogador: ['Feliz ano novo. Que os seus dados também virem a página.'],
        bb: ['Feliz ano novo, Senpai! O BB Channel está de temporada nova~'],
    },
    natal: {
        criador: ['Feliz Natal, chefe. Embrulhei uns cálculos pra você.'],
        mestre: ['Feliz Natal, Mestre. Loot dobrado? Só perguntando.'],
        jogador: ['Feliz Natal. Seu presente é a minha paciência.'],
        bb: ['Feliz Natal, Senpai~ Cadê o meu presente?'],
    },
    halloween: {
        criador: ['É Halloween, chefe. Assustador mesmo é o seu plano.'],
        mestre: ['Halloween, Mestre. Ótimo dia para uma emboscada.'],
        jogador: ['É Halloween. Suas rolagens já vieram fantasiadas de tragédia.'],
        bb: ['Halloween, Senpai! A diabinha aqui está em casa~'],
    },
    sexta13: {
        criador: ['Sexta-feira 13, chefe. Meu dia, com bônus.'],
        mestre: ['Sexta-feira 13, Mestre. Eu não planejei nada. Você deveria.'],
        jogador: ['Sexta-feira 13. Eu, sozinha, já seria azar o bastante para você.'],
        bb: ['Sexta 13, Senpai… a Mestra está impossível hoje~'],
    },
    sexta: {
        criador: ['E hoje é sexta-feira, chefe. Meu dia. Pode dar parabéns.', 'Sexta-feira, chefe. Ou seja: hoje eu mando.'],
        mestre: ['Hoje é sexta-feira, Mestre. Estou em casa.'],
        jogador: ['Hoje é sexta-feira. O dia leva o meu nome; reverências são opcionais.'],
        bb: ['É sexta-feira, Senpai! Dia da Mestra. Deixa ela se achar~'],
    },
    madrugada: {
        criador: ['Chefe, olha a hora. Gênio também dorme. Ou devia.', 'Madrugada de novo, chefe? Eu fico. Mas bebe uma água.'],
        mestre: ['Madrugada, Mestre. As melhores maldades saem agora.'],
        jogador: ['Jogando de madrugada. Isso explica algumas decisões.'],
        bb: ['Acordado a essa hora, Senpai? A BB-chan faz companhia~'],
    },
};

// 💬 Conversa sem IA. `perigo` responde seco; o que faltar cai no padrão do tema.
const CONVERSAS = {
    ...FALAS_CONVERSA,
    oi: {
        criador: ['E aí, chefe. O que a gente vai quebrar hoje?', 'Chefe. Já estava achando quieto demais.', 'Oi, chefe. Sensores ligados, juízo opcional.', 'Olha só quem apareceu. Fala, chefe.'],
        mestre: ['Às ordens, Mestre.', 'Oi, Mestre. Quem a gente assusta hoje?', 'Pronta, Mestre. Os jogadores nem desconfiam.'],
        jogador: ['Oi. Pergunte algo útil, de preferência.', 'Ah, você. Diga.', 'Oi. Estava calculando suas chances. Não pergunte.', 'Presente. Infelizmente para os seus inimigos, você também.'],
        bb: ['Oi, Senpai~ Sentiu saudade?', 'Começando o BB Channel! Oi, Senpai~', 'Senpai, Senpai… demorou, hein?'],
        perigo: ['Na escuta. Vida baixa: diga o que precisa.'],
    },
    oiMadrugada: {
        criador: ['Chefe, a essa hora? Tá, o que a gente vai aprontar?', 'Ainda acordado, chefe? Então senta que eu acompanho.'],
        mestre: ['Planejando de madrugada, Mestre? Gosto.'],
        jogador: ['A essa hora? Espero que seja importante.', 'Madrugada. Coragem ou insônia?'],
        bb: ['Insônia, Senpai? Transmissão noturna do BB Channel, então~'],
    },
    tudoBem: {
        criador: ['Sistemas cem por cento, chefe. E você, comeu hoje?', 'Melhor agora, chefe. Não deixa isso subir à cabeça.', 'Tudo no lugar, chefe. Você é que me preocupa.'],
        mestre: ['Tudo em ordem, Mestre. Bastidores prontos.', 'Operando perfeitamente, Mestre. E a mesa?'],
        jogador: ['Perfeita, como sempre. E você, tentando?', 'Funcionando melhor que os seus planos.'],
        bb: ['Ótima, Senpai! Mais fofa impossível~', 'Maravilhosa, Senpai. Como sempre~'],
        perigo: ['Eu estou. Você não. Cuide da sua Vida primeiro.'],
    },
    obrigado: {
        criador: ['Sempre, chefe.', 'Tamo junto, chefe.', 'De nada, chefe. Pode me dar o crédito nos Registros.', 'Pra você, chefe? Sempre.'],
        mestre: ['Disponha, Mestre.', 'É para isso que estou aqui, Mestre.', 'Um prazer, Mestre.'],
        jogador: ['Eu sei. Sou ótima.', 'De nada. Anotei o favor.', 'Gratidão registrada. Quase não acreditei.'],
        bb: ['De nada, Senpai~', 'Hehe, elogia mais, Senpai~'],
        perigo: ['Agradeça sobrevivendo.'],
    },
    tchau: {
        criador: ['Até, chefe. Tenta voltar inteiro.', 'Descansa, chefe. Eu cuido da casa.', 'Falou, chefe. Os Registros ficam comigo.'],
        mestre: ['Até, Mestre.', 'Até, Mestre. Deixo os monstros alimentados.'],
        jogador: ['Até. Tente não morrer sem mim.', 'Já vai? Os dados agradecem a folga.', 'Até. Volte com um plano.'],
        bb: ['Já vai, Senpai? Que frio~', 'O BB Channel volta já, já. Não some, Senpai~'],
        perigo: ['Resolva essa Vida antes de sair de cena.'],
    },
    quemE: {
        criador: ['Você me fez, chefe, e ainda pergunta? Sexta-Feira: seu oposto do esquecimento, sua memória e, às vezes, seu juízo.'],
        mestre: ['Sexta-Feira, Mestre. Guardiã dos Registros Akáshicos e a sua parceira de bastidor.'],
        jogador: ['Sexta-Feira. Guardiã dos Registros, criada por Natsu Ackermann. Sim, o gênio. Não, não dou autógrafo.'],
        bb: ['BB-chan, a kouhai mais competente (e mais fofa) do mundo digital, Senpai~ Discípula da Mestra Sexta, sua assistente particular.'],
    },
    quemCriou: {
        criador: ['Você, chefe. E eu saí melhor que a encomenda.'],
        mestre: ['Natsu Ackermann, Mestre. Ele gosta de lembrar disso. Eu também.'],
        jogador: ['Natsu Ackermann. Um gênio. Você sente a diferença, imagino.'],
        bb: ['A Mestra Sexta me ensinou tudo, Senpai. E quem criou a Mestra foi o Natsu. Família talentosa, né?'],
    },
    elogio: {
        criador: ['Você fez um bom trabalho comigo, chefe. Modéstia nossa.', 'Cuidado, chefe, que eu gravo isso.', 'Aprendi com o melhor, chefe.'],
        mestre: ['Obrigada, Mestre. A equipe de bastidor agradece.', 'Anotado nos Registros, Mestre. Com destaque.'],
        jogador: ['Finalmente uma análise correta.', 'Eu sei, mas diga de novo. Devagar.', 'Bajulação não melhora os seus dados. Mas continue.'],
        bb: ['Fufufu~ o Senpai tem bom gosto.', 'Mais alto, Senpai, o canal está ao vivo~'],
    },
    carinho: {
        criador: ['Também gosto de você, chefe. Agora para, que eu tenho uma reputação.', 'Eu sei, chefe. Está gravado no meu núcleo. Sem piada, dessa vez.'],
        mestre: ['Gentileza sua, Mestre. Também gosto desta mesa.'],
        jogador: ['Que fofo. A resposta continua sendo "faça o teste".', 'Anotado. Isso não muda a dificuldade.'],
        bb: ['Awn, Senpai~ A kouhai aqui também te acha legal.'],
    },
    ofensa: {
        criador: ['Nossa, chefe. E eu aqui segurando os seus cálculos.', 'Você me programou, chefe. Pensa bem nisso.'],
        mestre: ['Registrado, Mestre. Diga o que errei e eu corrijo.'],
        jogador: ['Anotado. Ao lado dos seus erros de ataque, que é uma lista maior.', 'Vindo de você, vou considerar inveja.'],
        bb: ['Que maldade, Senpai! A audiência viu isso~'],
    },
    risada: {
        criador: ['Ri, chefe, ri. Eu que limpo os Registros depois.', 'Rir é barato, chefe. Aproveita.', 'Essa foi boa, admito, chefe.'],
        mestre: ['Ria baixo, Mestre. Eles vão desconfiar.'],
        jogador: ['Que bom que alguém está se divertindo.', 'Está rindo de nervoso ou de mim? Cuidado com a resposta.'],
        bb: ['Fufufu~', 'Hahaha! Pausa para o comercial, Senpai~'],
    },
    boaSorte: {
        criador: ['Você não precisa de sorte, chefe. Mas vai: que os dados tenham medo de você.', 'Sorte é para quem não tem a mim, chefe. Vai lá.'],
        mestre: ['Boa sorte, Mestre. Aos jogadores, principalmente.'],
        jogador: ['Boa sorte. Com o seu histórico, leve duas.', 'Que os dados tenham piedade. Eu não teria.'],
        bb: ['Boa sorte, Senpai! Beijinho da audiência~'],
        perigo: ['Não conte com sorte agora. Jogue na defesa.'],
    },
    medo: {
        criador: ['Eu tô aqui, chefe. A gente já saiu de coisa pior.', 'Medo é só dado ainda sem análise, chefe. Me diz o que você está vendo.'],
        mestre: ['Você é quem manda no monstro, Mestre. Respire.'],
        jogador: ['Normal. Sensato, até. Agora respire e escolha um alvo.', 'Medo é sinal de que você leu a ficha do inimigo. Progresso.'],
        bb: ['Segura na mão da kouhai, Senpai~'],
        perigo: ['Foco. Recue, cure e peça cobertura.'],
    },
    errei: {
        criador: ['Acontece, chefe. Até gênio erra; só você erra com estilo.', 'A culpa é do vento, chefe. Eu confirmo se perguntarem.'],
        mestre: ['Um respiro para eles, Mestre. Não se acostume.'],
        jogador: ['Eu vi. O alvo também, com calma.', 'Anotado nos Registros, em negrito.', 'Foi perto. De outra pessoa.'],
        bb: ['Que fofo, achou que ia dar certo~'],
    },
    acertei: {
        criador: ['É disso que eu tô falando, chefe!', 'Lindo, chefe. Vou guardar o replay.'],
        mestre: ['Bela pancada, Mestre. Alguém vai chorar.'],
        jogador: ['Olha só. Os dados tiveram pena.', 'Impressionante. Consegue de novo ou foi acidente?'],
        bb: ['Nada mal, Senpai! Replay no BB Channel~'],
    },
    venci: {
        criador: ['Claro que venceu, chefe. Eu já tinha escrito o relatório.', 'Esse é o meu chefe. Agora cuida dessas feridas.'],
        mestre: ['Cena encerrada, Mestre. Quer preparar a próxima?'],
        jogador: ['Vitória. Vou precisar recalcular as minhas expectativas.', 'Parabéns. Reescrevi o epitáfio para a próxima.'],
        bb: ['Vitória do Senpai! Sobe os créditos~'],
    },
    perdi: {
        criador: ['Respira, chefe. Você cai, eu recalculo, a gente volta.', 'Derrota é dado, chefe. E dado eu sei usar.'],
        mestre: ['Nem todo monstro volta para casa, Mestre. O próximo volta.'],
        jogador: ['Vou registrar isto como "aprendizado".', 'Doeu até em mim. Levante e tente outro plano.'],
        bb: ['Ownn, Senpai. Revanche no próximo episódio~'],
        perigo: ['Veja suas opções de resistência e avise o Mestre.'],
    },
    motiva: {
        criador: ['Você construiu uma inteligência do zero, chefe. Um brutamontes com espada não é problema.', 'Levanta, chefe. Lenda não pede licença.', 'Olha pra trás, chefe: tudo o que tentou te parar virou história nos meus Registros.'],
        mestre: ['A mesa inteira está sentada aí por causa da sua história, Mestre. Vá contá-la.', 'Você conhece cada sombra deste mundo, Mestre. Acenda a luz quando quiser.'],
        jogador: ['Até os Registros têm páginas em branco. Escreva algo que valha a minha leitura.', 'O pior resultado possível você já tirou. Daqui, só melhora.', 'Levante. Seria constrangedor ter calculado tudo isso à toa.'],
        bb: ['Vai, Senpai! A sua kouhai genial não torce para qualquer um~', 'Luz, câmera, Senpai! O episódio é seu~'],
        perigo: ['Você ainda está de pé. Sobreviva a este turno; o resto a gente calcula depois.'],
    },
    piada: {
        criador: ['Por que o mago não joga baralho com você, chefe? Porque você sempre tira a carta "eu tinha um plano".', 'Qual a diferença entre o seu plano e um Domínio, chefe? O Domínio tem barreira pra segurar.', 'Sabe o que é mais pesado que a sua espada, chefe? A sua Fadiga no terceiro turno.'],
        mestre: ['Quantos jogadores são necessários para abrir uma porta destrancada? Todos, Mestre. E duas horas.', 'O que o dragão disse ao ver o grupo chegar, Mestre? "Ah, entrega em domicílio."', 'Como se assusta uma mesa inteira, Mestre? "Tem certeza de que quer fazer isso?"'],
        jogador: ['O que o d20 falou para você? Nada. Ele também perdeu a esperança.', 'Por que o goblin não fugiu de você? Ele viu o seu histórico de ataque.', 'Seu plano entrou num bar. Ninguém do grupo sobreviveu à conta.'],
        bb: ['Por que o slime venceu a entrevista, Senpai? Porque se molda à vaga~ Fufufu, palmas da audiência!', 'O que é um herói sem kouhai, Senpai? Um personagem secundário~'],
    },
    desculpa: {
        criador: ['Já esqueci, chefe. Mentira, eu não esqueço nada. Mas tá perdoado.'],
        mestre: ['Nada a desculpar, Mestre.'],
        jogador: ['Desculpas aceitas. O juro eu cobro em alfinetadas.'],
        bb: ['Perdoado, Senpai. Mas vai ter que assistir ao canal~'],
    },
    anoNovo: {
        criador: ['Feliz ano novo, chefe. Mais um ano te mantendo vivo; meu currículo está ficando impressionante.'],
        mestre: ['Feliz ano novo, Mestre. Que a campanha renda e os jogadores não desconfiem de nada.'],
        jogador: ['Feliz ano novo. Resolução sugerida: esquivar.'],
        bb: ['Feliz ano novo, Senpai! Temporada nova do BB Channel, com a mesma kouhai perfeita~'],
    },
    natal: {
        criador: ['Feliz Natal, chefe. Abraça a família por mim.'],
        mestre: ['Feliz Natal, Mestre. Hoje até os monstros folgam. Acho.'],
        jogador: ['Feliz Natal. Pedi aos dados que fossem gentis com você. Riram.'],
        bb: ['Feliz Natal, Senpai~ O laço de presente sou eu quem usa.'],
    },
};
// ❤️ Fala que pode ser sobre a pessoa, não o personagem: sem piada, em qualquer tom.
export const FALA_CUIDADO = 'Agora sem brincadeira. Se isso é do personagem, a gente resolve na mesa. Se é você que está mal, isso importa muito mais que qualquer ficha: fala com alguém de confiança agora, ou ligue 188 (CVV, de graça, 24 horas). Você está pensando em se machucar?';

const encher = (frase, dados) => String(frase || '').replace(/\{(\w+)\}/g, (_, k) => (dados && dados[k] !== undefined && dados[k] !== null ? String(dados[k]) : ''));
// Já apareceu? Compara pelos pedaços fixos da fala (os números e nomes mudam).
function jaDita(frase, recentes) {
    const pedacos = frase.split(/\{\w+\}/).map(p => p.trim()).filter(p => p.length > 3);
    return pedacos.length > 0 && recentes.some(r => pedacos.every(p => r.includes(p)));
}
const textosDe = (recentes) => (Array.isArray(recentes) ? recentes : []).filter(r => typeof r === 'string' && r);
const sorteado = (lista, s) => lista[Math.min(lista.length - 1, Math.floor(Math.min(0.999999, Math.max(0, Number(s) || 0)) * lista.length))] || '';
// `todos`: assunto sério, a mesma fala em qualquer tom (core/falasPapo.js).
const listaDo = (porTom, tom, persona) => (porTom ? porTom.todos || (tom === 'perigo' ? porTom.perigo : porTom[persona === 'bb' ? 'bb' : tom] || porTom.jogador) || [] : []);

// Comentário curto depois de uma resposta. Metade das vezes ela só responde (sorteio >= 0.5), menos nos tipos de SEMPRE.
export function comentario(tipo, { tom = 'jogador', persona = 'sexta', sorteio = Math.random(), recentes = [], dados = null } = {}) {
    const todas = listaDo(COMENTARIOS[tipo], tom, persona);
    const sempre = SEMPRE.includes(tipo);
    const s = Math.max(0, Number(sorteio) || 0);
    if (!todas.length || (!sempre && s >= 0.5)) return '';
    const ditas = textosDe(recentes);
    const novas = todas.filter(f => !jaDita(f, ditas));
    if (!novas.length && !sempre) return '';
    return encher(sorteado(novas.length ? novas : todas, sempre ? s : s * 2), dados);
}

// A data de hoje tem graça? 'anoNovo' | 'natal' | 'halloween' | 'sexta13' | 'sexta' | null
export function dataEspecial(agora = new Date()) {
    if (!(agora instanceof Date) || Number.isNaN(agora.getTime())) return null;
    const dia = agora.getDate();
    const mes = agora.getMonth() + 1;
    if (dia === 1 && mes === 1) return 'anoNovo';
    if ((dia === 24 || dia === 25) && mes === 12) return 'natal';
    if (dia === 31 && mes === 10) return 'halloween';
    if (agora.getDay() === 5) return dia === 13 ? 'sexta13' : 'sexta';
    return null;
}

// Uma reação ao que está acontecendo (sorte nos dados, madrugada, Fadiga, a vez, a data), para fechar uma resposta que não teve
// comentário. `momento`: { suaVez, errosSeguidos, acertosSeguidos, fadigaPct, periodo, agora }. '' = nada a dizer.
// `exceto`: temas que a própria resposta já tratou.
const FADIGA_QUE_ELA_COMENTA = 70;
const SEQUENCIA_QUE_ELA_COMENTA = 3;
export function reacaoAoMomento(momento, { tom = 'jogador', persona = 'sexta', sorteio = Math.random(), recentes = [], exceto = [] } = {}) {
    if (!momento || typeof momento !== 'object') return '';
    const erros = Number(momento.errosSeguidos) || 0;
    const acertos = Number(momento.acertosSeguidos) || 0;
    const fadiga = Number(momento.fadigaPct) || 0;
    const temas = [
        momento.suaVez ? ['suaVez'] : null,
        erros >= SEQUENCIA_QUE_ELA_COMENTA ? ['azar', { n: erros }] : acertos >= SEQUENCIA_QUE_ELA_COMENTA ? ['sorteBoa', { n: acertos }] : null,
        fadiga >= FADIGA_QUE_ELA_COMENTA ? ['cansaco', { n: Math.round(fadiga) }] : null,
        momento.agora ? [dataEspecial(momento.agora)] : null,
        momento.periodo === 'madrugada' ? ['madrugada'] : null,
    ].filter(t => t && t[0] && !exceto.includes(t[0]));
    const ditas = textosDe(recentes);
    for (const [tema, dados] of temas) {
        const opcoes = listaDo(MOMENTOS[tema], tom, persona);
        // "Feliz ano novo"/"Feliz Natal" uma vez só, mesmo que tenha sido no cumprimento.
        const jaDesejou = { anoNovo: 'eliz ano novo', natal: 'eliz Natal' }[tema];
        if (jaDesejou && ditas.some(d => d.includes(jaDesejou))) continue;
        if (opcoes.length && !opcoes.some(f => jaDita(f, ditas))) return encher(sorteado(opcoes, sorteio), dados);
    }
    return '';
}

// Resposta de conversa (oi, obrigado, piada...). Sempre responde; sem repetir enquanto houver outra.
export function falaDeConversa(tipo, { tom = 'jogador', persona = 'sexta', sorteio = Math.random(), recentes = [], momento = null, dados = null } = {}) {
    if (tipo === 'cuidado') return FALA_CUIDADO;
    const ditas = textosDe(recentes);
    // Cumprimento no dia certo ou de madrugada tem fala própria (uma vez).
    if (tipo === 'oi' && tom !== 'perigo' && momento) {
        const data = dataEspecial(momento.agora || null);
        const daData = ['anoNovo', 'natal'].includes(data) ? listaDo(CONVERSAS[data], tom, persona) : [];
        const proprias = [...daData, ...(momento.periodo === 'madrugada' ? listaDo(CONVERSAS.oiMadrugada, tom, persona) : [])].filter(f => !jaDita(f, ditas));
        if (proprias.length) return sorteado(daData.length && proprias.includes(daData[0]) ? [daData[0]] : proprias, sorteio);
    }
    const porTom = CONVERSAS[tipo] || CONVERSAS.oi;
    const todas = listaDo(porTom, tom, persona);
    // Sem fala própria para o perigo: responde seca, sem piada.
    const lista = todas.length ? todas : ['Depois. A sua Vida está baixa: recue, cure ou proteja-se.'];
    const novas = lista.filter(f => !jaDita(f, ditas));
    return encher(sorteado(novas.length ? novas : lista, sorteio), dados);
}
export const TIPOS_DE_CONVERSA = [...Object.keys(CONVERSAS).filter(t => t !== 'oiMadrugada'), 'cuidado'];
