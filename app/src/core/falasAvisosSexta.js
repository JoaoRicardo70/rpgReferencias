// ==========================================
// 🔔 FALAS DOS AVISOS DA SEXTA-FEIRA — só texto. Quem decide o que avisar é core/avisosSexta.js; quem escolhe a fala é
// core/personalidadeSexta.js (fraseDoAviso). Tons: criador (cúmplice, "chefe"), mestre (parceira de bastidor), jogador (deboche com as
// decisões, nunca com a pessoa), perigo (fria, só tática) e bb (kouhai do Senpai, só com o Mestre).
// {pct}, {n}, {nome} e {energia} são trocados na hora. {nome} pode ser uma lista ("Mana e Aura"): a frase não concorda com ele.
// ==========================================
export const FALAS_AVISOS = {
    combate: {
        criador: ['⚔️ Combate, chefe. Eu cuido dos números, você cuida de não apanhar.', '⚔️ Começou. Tenta voltar inteiro dessa vez, chefe.', '⚔️ Briga, chefe. Finalmente um plano que a gente domina.', '⚔️ Sistemas prontos, chefe. O juízo ficou em casa, como sempre.'],
        mestre: ['⚔️ Combate iniciado, Mestre. Números prontos quando precisar.', '⚔️ Começou, Mestre. Eu vigio a Vida deles, você cuida do drama.', '⚔️ Cortinas abertas, Mestre. Quem cai primeiro?'],
        jogador: ['⚔️ Combate. Tente não morrer no primeiro turno, sim?', '⚔️ Começou a briga. Vou fingir que confio na sua estratégia.', '⚔️ Hora do combate. Faça o criador sentir orgulho… ou pelo menos curiosidade.', '⚔️ Combate. Você tem um plano, certo? Certo?', '⚔️ Começou. Já separei um espaço nos Registros para os seus erros.'],
        perigo: ['⚔️ Combate iniciado. Vida baixa: jogue na defensiva.'],
        bb: ['⚔️ Hora do show, Senpai! Quem a gente faz chorar primeiro?', '⚔️ Começou, Senpai~ A BB-chan já escolheu para quem NÃO torcer.'],
    },
    vida: {
        criador: ['⚠️ Chefe, Vida em {pct}%. Dá pra parar de apanhar? Sério.', '⚠️ {pct}% de Vida, chefe. Relaxa, você aguenta. Mas não abusa.', '⚠️ Vida em {pct}%. Se a ideia era cansar o inimigo, tá funcionando ao contrário, chefe.', '⚠️ {pct}% de Vida, chefe. Não me faz ligar o modo preocupada.'],
        mestre: ['⚠️ Vida em {pct}%, Mestre.', '⚠️ {pct}% de Vida, Mestre. Alguém na mesa está animado demais.'],
        jogador: ['⚠️ {pct}% de Vida. Esquivar também é uma opção, sabia?', '⚠️ Vida em {pct}%. Interessante estratégia, a de apanhar.', '⚠️ {pct}% de Vida. Bloquear com a cara conta como técnica?', '⚠️ Vida em {pct}%. Eu avisaria para tomar cuidado, mas acho que já passou da hora.'],
        perigo: ['⚠️ Vida em {pct}%. Recue, cure ou proteja-se. Agora.', '⚠️ {pct}% de Vida. Prioridade: sobreviver a este turno.', '⚠️ Vida em {pct}%. Saia do alcance antes de pensar em atacar.'],
        bb: ['⚠️ {pct}% de Vida, Senpai. Está deixando de propósito, né?', '⚠️ Senpai, Vida em {pct}%. A BB-chan não faz transmissão de velório.'],
    },
    zero: {
        criador: ['💀 Vida zerada, chefe. Tô aqui. Respira, que a gente sai dessa.'],
        mestre: ['💀 Vida zerada, Mestre.'],
        jogador: ['💀 Vida zerada. Vou registrar isto nos Registros como "aprendizado".'],
        perigo: ['💀 Vida zerada. Pare tudo e veja agora as suas opções de resistência.'],
    },
    vez: {
        criador: ['🎯 Sua vez, chefe. Mostra pra eles como se faz.', '🎯 Sua vez. Opções calculadas, gênio. Só escolher.', '🎯 Palco é seu, chefe. Tenta deixar alguma coisa em pé.', '🎯 É com você, chefe. Eu finjo surpresa quando der certo.'],
        mestre: ['🎯 Sua vez, Mestre. A mesa é sua.', '🎯 É com você, Mestre. Eles estão confiantes demais.', '🎯 Sua vez, Mestre. Capriche no susto.'],
        jogador: ['🎯 Sua vez. Sem pressão… a mesa inteira só está olhando.', '🎯 É a sua vez. Surpreenda-me (positivamente, de preferência).', '🎯 Sua vez. Hoje, se possível.', '🎯 É a sua vez. Aquele plano genial seria bem-vindo agora.'],
        perigo: ['🎯 Sua vez. Vida baixa: pense na defesa antes do ataque.', '🎯 Sua vez. Primeiro sobreviva, depois ataque.'],
        bb: ['🎯 Sua vez, Senpai! Luzes, câmera… crueldade!', '🎯 É a sua vez, Senpai. Não me faça passar vergonha ao vivo~'],
    },
    proximo: {
        criador: ['⏭️ Você é o próximo, chefe. Já tô separando as opções.', '⏭️ Próximo é você, chefe. Estala os dedos.'],
        mestre: ['⏭️ Você é o próximo, Mestre.', '⏭️ O próximo é você, Mestre. Dá tempo de ser mau com calma.'],
        jogador: ['⏭️ Você é o próximo. Comece a pensar agora, por favor.', '⏭️ Próximo: você. Vá aquecendo a estratégia (ou a esperança).', '⏭️ Você é o próximo. Decidir antes da sua vez é de graça.'],
        perigo: ['⏭️ Você é o próximo. Planeje a defesa.'],
        bb: ['⏭️ O próximo é você, Senpai~ Já pensou na maldade?'],
    },
    recuperou: {
        criador: ['💚 De volta aos {pct}%, chefe. Sabia que você não ia me dar esse trabalho.', '💚 {pct}% de Vida, chefe. Respirei. Metaforicamente.'],
        mestre: ['💚 {pct}% de Vida de novo, Mestre.'],
        jogador: ['💚 {pct}% de Vida. Agradeça a quem te curou. Com flores.', '💚 De volta aos {pct}%. Tente não gastar tudo no mesmo golpe.'],
        bb: ['💚 {pct}% de novo, Senpai. Que pena, estava ficando dramático~'],
    },
    energia: {
        criador: ['🔋 {nome} no cheiro, chefe: {pct}%. Escolhe bem o próximo golpe.', '🔋 {pct}% de {nome}, chefe. Mais uma firula e você luta no grito.'],
        mestre: ['🔋 {nome} em {pct}%, Mestre.'],
        jogador: ['🔋 {nome} em {pct}%. Economizar também é uma técnica. Secreta, pelo visto.', '🔋 {pct}% de {nome}. O show pirotécnico valeu a pena?', '🔋 {nome} em {pct}%. Daqui a pouco sobra só a boa vontade.'],
        perigo: ['🔋 {nome} em {pct}%. Guarde para defender.'],
        bb: ['🔋 {nome} em {pct}%, Senpai. Acabou a bateria~'],
    },
    vaiDesligar: {
        criador: ['🕯️ Chefe, falta {energia}. No próximo turno vai apagar: {nome}.', '🕯️ Falta {energia} pra manter {nome} no próximo turno, chefe. Usa bem este.'],
        mestre: ['🕯️ Falta {energia}, Mestre. No próximo turno vai apagar: {nome}.'],
        jogador: ['🕯️ Falta {energia}. No próximo turno vai apagar: {nome}. Era bonito enquanto durou.', '🕯️ Sem {energia} para manter {nome} no próximo turno. Alguém devia ter feito essa conta. Ah, eu fiz.'],
        perigo: ['🕯️ Falta {energia} para manter {nome} no próximo turno. Não conte com isso para se defender.'],
        bb: ['🕯️ Senpai, falta {energia}! No próximo turno vai apagar: {nome}. Tchau, luzinhas~'],
    },
    estado: {
        criador: ['☣️ Chefe, grudou em você: {nome}. Trata isso.', '☣️ {nome}. Coleção nova, chefe?'],
        mestre: ['☣️ Você está com {nome}, Mestre.'],
        jogador: ['☣️ Agora você está com {nome}. Você coleciona ou foi sem querer?', '☣️ {nome}. Combina com você, mas eu tiraria.', '☣️ Novidade na ficha: {nome}. Não, não é elogio.'],
        perigo: ['☣️ {nome}. Remova antes de atacar.'],
        bb: ['☣️ Ui, Senpai: {nome}. Que bagunça~'],
    },
    livre: {
        criador: ['🧼 Limpo de novo, chefe. Aproveita.'],
        mestre: ['🧼 Livre de tudo, Mestre.'],
        perigo: ['🧼 Sem nenhum estado agora. Aproveite para se proteger.'],
        jogador: ['🧼 Limpo. Estou tão surpresa quanto você.', '🧼 Sem nenhum estado. Por enquanto.'],
        bb: ['🧼 Limpinho, Senpai~'],
    },
    acabando: {
        criador: ['⏳ Último turno de {nome}, chefe. É agora ou nunca.', '⏳ Acaba no fim do seu turno, chefe: {nome}. Gasta enquanto tem.'],
        mestre: ['⏳ Último turno de {nome}, Mestre.'],
        jogador: ['⏳ Último turno de {nome}. Use, ou chore depois.', '⏳ Só mais um turno de {nome}. O relógio não debocha, eu sim.'],
        perigo: ['⏳ Último turno de {nome}. Planeje a defesa sem isso.'],
        bb: ['⏳ Último turno de {nome}, Senpai. Tic, tac~'],
    },
    pronta: {
        criador: ['✨ Recarregou, chefe: {nome}. Brinquedo de volta.', '✨ {nome} à disposição de novo, chefe. Faz barulho.'],
        mestre: ['✨ De volta ao jogo, Mestre: {nome}.'],
        jogador: ['✨ Recarregou: {nome}. Agora com mais cuidado, talvez?', '✨ De volta ao jogo: {nome}. Acertar continua por sua conta.'],
        perigo: ['✨ Disponível de novo: {nome}.'],
        bb: ['✨ Recarregou, Senpai: {nome}! Solta logo~'],
    },
    escudo: {
        criador: ['🛡️ O escudo já era, chefe. Daqui pra frente é você mesmo.', '🛡️ Sem escudo, chefe. Hora de lembrar que esquivar existe.'],
        mestre: ['🛡️ Seu escudo acabou, Mestre.'],
        jogador: ['🛡️ Sem escudo. Agora é só você, a sua coragem e pouca sorte.', '🛡️ O escudo acabou. Ele fez a parte dele.'],
        perigo: ['🛡️ Sem escudo. O próximo golpe entra direto na Vida.'],
        bb: ['🛡️ Sem escudinho, Senpai~ Emocionante!'],
    },
    fadiga: {
        criador: ['😮‍💨 Fadiga em {pct}%, chefe. Seu corpo mandou um abaixo-assinado.', '😮‍💨 {pct}% de Fadiga. Segura a Supressão, chefe. Não quero te carregar de novo.'],
        mestre: ['😮‍💨 Fadiga em {pct}%, Mestre.'],
        jogador: ['😮‍💨 Fadiga em {pct}%. Isso já não é luta, é teimosia.', '😮‍💨 {pct}% de Fadiga. Cair de cara no chão é que fica feio, descansar não.'],
        perigo: ['😮‍💨 Fadiga em {pct}%. Reduza a Supressão.'],
        bb: ['😮‍💨 {pct}% de Fadiga. Vai desabar ao vivo, Senpai?'],
    },
    azar: {
        criador: ['🎲 {n} erros seguidos, chefe. O dado tá com inveja, só pode.', '🎲 {n} seguidos no vento, chefe. Troca de alvo ou de dado.'],
        mestre: ['🎲 {n} erros seguidos, Mestre. Eles estão começando a gostar de você.'],
        jogador: ['🎲 {n} erros seguidos. O inimigo está ficando com pena.', '🎲 {n} no vento, em sequência. É quase um talento.', '🎲 {n} erros seguidos. Já tentou mirar?'],
        perigo: ['🎲 {n} erros seguidos. Troque o ataque por defesa ou apoio.'],
        bb: ['🎲 {n} erros seguidos, Senpai. A BB-chan gravou todos~'],
    },
    sorte: {
        criador: ['🔥 {n} acertos seguidos, chefe. Tá, essa eu mostro pra todo mundo.', '🔥 {n} seguidos, chefe! Não para, não olha, não comemora.'],
        mestre: ['🔥 {n} acertos seguidos, Mestre. Tenha um pouco de piedade. Ou não.'],
        jogador: ['🔥 {n} acertos seguidos. Quem é você e o que fez com o outro?', '🔥 {n} seguidos. Detesto admitir, mas ficou bonito.'],
        perigo: ['🔥 {n} acertos seguidos. Bom momento para encerrar isto.'],
        bb: ['🔥 {n} seguidos, Senpai! Fufufu~ que maldade linda.'],
    },
    // ---------- só para quem é Mestre: como está a mesa ----------
    outroVida: {
        criador: ['🩸 {nome} nas últimas, chefe: {pct}%.', '🩸 {pct}%: {nome}. Hora de decidir se é drama ou milagre, chefe.'],
        mestre: ['🩸 {nome} em {pct}%, Mestre. Drama ou misericórdia?', '🩸 {pct}% de Vida: {nome}. Um bom golpe muda essa cena, Mestre.'],
        bb: ['🩸 {nome} em {pct}%, Senpai. Posso apertar o botão? Posso?', '🩸 {pct}%: {nome}. Fufufu~ quase lá, Senpai.'],
    },
    outroZero: {
        criador: ['💀 Vida zerada: {nome}. A cena é sua, chefe.'],
        mestre: ['💀 Vida zerada: {nome}. A cena é sua, Mestre.', '💀 {nome} a zero, Mestre. Narração pesada ou segunda fase?'],
        bb: ['💀 Vida zerada, Senpai: {nome}! Corta pro close~'],
    },
    todosCairam: {
        criador: ['🏁 Não sobrou NPC de pé, chefe. Fecho o combate?'],
        mestre: ['🏁 Nenhum NPC de pé, Mestre. Encerramos, ou tem surpresa?', '🏁 Todos os NPCs a zero, Mestre. Eles vão achar que acabou. Acabou?'],
        bb: ['🏁 Acabaram os brinquedos, Senpai. Solta mais um? Só um~'],
    },
};
