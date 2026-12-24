import React, { useCallback, useState } from 'react';
import { testarConexaoVoz } from '../../services/testeConexaoVoz';
import { diagnosticoDeConexao } from '../../core/iceServers';

// 🩺 "Testar minha conexão": mostra se este aparelho consegue entrar na chamada com todo mundo (core/iceServers.js).
export default function TesteConexaoVoz() {
    const [estado, setEstado] = useState({ testando: false, resultado: null });
    const testar = useCallback(async () => {
        setEstado({ testando: true, resultado: null });
        const tipos = await testarConexaoVoz();
        setEstado({ testando: false, resultado: diagnosticoDeConexao(tipos) });
    }, []);
    return (
        <div className="teste-conexao-voz">
            <button type="button" className="btn-neon btn-small" onClick={testar} disabled={estado.testando}>
                {estado.testando ? '⏳ Testando a conexão...' : '🩺 Testar minha conexão'}
            </button>
            {estado.resultado && <p className={`teste-conexao-voz-resultado ${estado.resultado.nivel}`} role="status">{estado.resultado.texto}</p>}
        </div>
    );
}
