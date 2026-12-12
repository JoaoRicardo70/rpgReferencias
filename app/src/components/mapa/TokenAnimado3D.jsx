import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { montarTrajeto, posicaoNoTrajeto, pulinhoNoTrajeto, flutuacao, faseDoNome } from '../../core/movimento3D';

const MEIA_ALTURA = 0.5; // o token é um cilindro de altura 1: o centro fica meia casa acima de onde ele "pisa"
const PASSO_MAXIMO = 0.1; // segundos: se a aba ficou parada, a animação não dá um salto gigante ao voltar
const COR_SOMBRA = '#000000';

// 🏃 Um personagem no 3D. A posição das regras (casa e altitude) chega pelas props; quando ela muda, o token não
// teletransporta: anda até lá contornando obstáculos, ou voa num arco por cima deles (core/movimento3D.js). Parado no ar,
// flutua de leve, com uma sombra no chão e uma linha mostrando a altura.
export default function TokenAnimado3D({ tk, altitude, alturas, mapSize, aoClicar }) {
    const grupo = useRef(null);
    const sombra = useRef(null);
    const linha = useRef(null);
    const atual = useRef([tk.x + 0.5, altitude, tk.y + 0.5]); // onde está desenhado agora: [x, altura, z] em casas
    const trajeto = useRef(null);
    const inicio = useRef(0);
    const relogio = useRef(0);
    const paradoDesde = useRef(0);
    const fase = faseDoNome(tk.nome);
    const relevo = useRef({ alturas, mapSize });
    relevo.current = { alturas, mapSize };

    // Mudou a posição nas regras: monta o caminho a partir de onde ele está desenhado (mesmo no meio de outro caminho).
    useEffect(() => {
        const [cx, ca, cz] = atual.current;
        const novo = montarTrajeto({ x: cx - 0.5, y: cz - 0.5, alt: ca }, { x: tk.x, y: tk.y, alt: altitude }, relevo.current);
        if (novo) {
            trajeto.current = novo;
            inicio.current = relogio.current;
        } else {
            trajeto.current = null;
            atual.current = [tk.x + 0.5, altitude, tk.y + 0.5];
            paradoDesde.current = relogio.current; // apareceu direto: a flutuação recomeça suave, sem tranco
        }
    }, [tk.x, tk.y, altitude]);

    // Posição inicial (antes do primeiro quadro), sem passar `position` pelas props: senão cada mudança daria um salto.
    useLayoutEffect(() => {
        const g = grupo.current;
        if (g?.position?.set) g.position.set(atual.current[0], atual.current[1] + MEIA_ALTURA, atual.current[2]);
    }, []);

    useFrame((_, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        const caminho = trajeto.current;
        let pulinho = 0;
        if (caminho) {
            const t = (relogio.current - inicio.current) / caminho.duracao;
            atual.current = posicaoNoTrajeto(caminho, t);
            pulinho = pulinhoNoTrajeto(caminho, t);
            if (t >= 1) { trajeto.current = null; paradoDesde.current = relogio.current; }
        }
        const [x, alt, z] = atual.current;
        const altura = alt + pulinho + (trajeto.current ? 0 : flutuacao(alt, relogio.current - paradoDesde.current, fase));
        if (grupo.current) grupo.current.position.set(x, altura + MEIA_ALTURA, z);
        if (sombra.current) {
            sombra.current.visible = altura > 0.05;
            sombra.current.position.set(x, 0.03, z);
            const encolhe = 1 / (1 + altura * 0.12); // quanto mais alto, menor e mais fraca a sombra
            sombra.current.scale.set(encolhe, encolhe, encolhe);
        }
        if (linha.current) {
            linha.current.visible = altura > 0.3;
            linha.current.position.set(x, altura / 2, z);
            linha.current.scale.set(1, Math.max(0.001, altura), 1);
        }
    });

    const clicar = useCallback((e) => {
        if (!aoClicar) return;
        e.stopPropagation();
        aoClicar(tk.nome);
    }, [aoClicar, tk.nome]);

    return (
        <>
            <group ref={grupo}>
                <mesh castShadow onClick={clicar}>
                    <cylinderGeometry args={[0.4, 0.4, 1, 32]} />
                    <meshStandardMaterial color={tk.cor} opacity={0.9} transparent />
                </mesh>
                <Html position={[0, 1, 0]} center style={{ pointerEvents: 'none' }}>
                    <div style={{
                        background: 'rgba(0,0,0,0.8)', padding: '2px 6px', borderRadius: '4px',
                        color: '#fff', fontSize: '12px', fontWeight: 'bold', border: `1px solid ${tk.cor}`,
                        textShadow: '0 0 5px #000'
                    }}>
                        {tk.vulto ? '?' : `${tk.nome} ${tk.z > 0 ? `☁️ ${tk.z}m` : ''}`}
                    </div>
                </Html>
            </group>
            {/* Sombra no chão e linha de altura: só para quem está no ar. */}
            <mesh ref={sombra} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
                <circleGeometry args={[0.42, 24]} />
                <meshBasicMaterial color={COR_SOMBRA} transparent opacity={0.35} depthWrite={false} />
            </mesh>
            <mesh ref={linha} visible={false}>
                <cylinderGeometry args={[0.025, 0.025, 1, 6]} />
                <meshBasicMaterial color={tk.cor} transparent opacity={0.55} depthWrite={false} />
            </mesh>
        </>
    );
}
