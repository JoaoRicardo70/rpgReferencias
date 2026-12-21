// ♿ Props para um elemento que não é <button> (bolinha, cor, ✖ dentro de texto) funcionar como botão também pelo teclado
// (Tab até ele, Enter ou Espaço) e ser anunciado pelos leitores de tela. A aparência não muda.
export function propsDeBotao(aoAtivar, rotulo) {
    return {
        role: 'button',
        tabIndex: 0,
        ...(rotulo ? { 'aria-label': rotulo } : {}),
        onClick: aoAtivar,
        onKeyDown: (e) => {
            // Só a tecla apertada NO próprio elemento: Enter/Espaço num botão de dentro (✖, +) continua sendo daquele botão.
            if (e.target !== e.currentTarget) return;
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            aoAtivar(e);
        },
    };
}
