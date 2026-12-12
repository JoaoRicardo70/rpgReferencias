import React, { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { DoubleSide } from 'three';
import { montarTrajeto, posicaoNoTrajeto, pulinhoNoTrajeto, flutuacao, faseDoNome } from '../../core/movimento3D';
import {
    LARGURA_PLACA, ALTURA_PLACA, ALTURA_BASE, RAIO_BASE, COR_SEM_TINGIR,
    letraDoToken, imagemDoToken, anguloParaCamera, alturaDoRotulo,
} from '../../core/standee3D';
import { useTexturasDoStandee } from './texturaStandee';

const PASSO_MAXIMO = 0.1; // segundos: se a aba ficou parada, a animação não dá um salto gigante ao voltar
const COR_SOMBRA = '#000000';

// 🏃🪧 Um personagem no 3D: um standee (placa em pé com a imagem da ficha, sobre uma base na cor do jogador) que vira
// de frente para a câmera. Sem imagem, ou se ela não carregar, a placa mostra a inicial; vulto é uma placa cinza com "?".
// A posição das regras (casa e altitude) chega pelas props; quando ela muda, o token não
// teletransporta: anda até lá contornando obstáculos, ou voa num arco por cima deles (core/movimento3D.js). Parado no ar,
// flutua de leve, com uma sombra no chão e uma linha mostrando a altura.
export default function TokenAnimado3D({ tk, altitude, alturas, mapSize, aoClicar }) {
    const grupo = useRef(null);
    const placa = useRef(null);
    const sombra = useRef(null);
    const linha = useRef(null);
    const atual = useRef([tk.x + 0.5, altitude, tk.y + 0.5]); // onde está desenhado agora: [x, altura, z] em casas
    const trajeto = useRef(null);
    const inicio = useRef(0);
    const relogio = useRef(0);
    const paradoDesde = useRef(0);
    const fase = faseDoNome(tk.nome);
    const texturas = useTexturasDoStandee(imagemDoToken(tk), tk.cor, letraDoToken(tk));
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
        if (g?.position?.set) g.position.set(atual.current[0], atual.current[1], atual.current[2]);
    }, []);

    useFrame((estado, delta) => {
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
        if (grupo.current) grupo.current.position.set(x, altura, z); // o grupo fica nos pés do standee
        const cam = estado?.camera?.position;
        if (placa.current && cam) placa.current.rotation.y = anguloParaCamera(x, z, cam.x, cam.z);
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
                {/* Base redonda na cor do jogador, com o retrato em cima (vista de cima, parece o token do 2D). */}
                <mesh castShadow receiveShadow position={[0, ALTURA_BASE / 2, 0]} onClick={clicar}>
                    <cylinderGeometry args={[RAIO_BASE, RAIO_BASE * 1.08, ALTURA_BASE, 32]} />
                    <meshStandardMaterial color={tk.cor} emissive={tk.cor} emissiveIntensity={0.25} roughness={0.5} metalness={0.2} />
                </mesh>
                {/* A placa (e o retrato da base, para não ficar de cabeça para baixo): giram só em pé para ficar de frente para a câmera (no useFrame). */}
                <group ref={placa}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ALTURA_BASE + 0.003, 0]}>
                        <circleGeometry args={[RAIO_BASE * 0.86, 32]} />
                        <meshBasicMaterial key={texturas?.retrato?.uuid || 'sem-retrato'} map={texturas?.retrato || null} color={texturas ? COR_SEM_TINGIR : tk.cor} toneMapped={false} />
                    </mesh>
                    <mesh castShadow position={[0, ALTURA_BASE + ALTURA_PLACA / 2, 0]} onClick={clicar}>
                        <planeGeometry args={[LARGURA_PLACA, ALTURA_PLACA]} />
                        <meshBasicMaterial key={texturas?.placa?.uuid || 'sem-placa'} map={texturas?.placa || null} color={texturas ? COR_SEM_TINGIR : tk.cor} alphaTest={0.5} side={DoubleSide} toneMapped={false} />
                    </mesh>
                </group>
                {/* O nome fica preso pela borda de baixo no topo da placa (com a câmera inclinada, centrado ele tampava a imagem). */}
                <Html position={[0, alturaDoRotulo(), 0]} style={{ pointerEvents: 'none' }}>
                    <div className="token3d-rotulo" style={{ borderColor: tk.cor }}>
                        {tk.vulto ? '?' : `${tk.nome}${tk.z > 0 ? ` ☁️ ${tk.z}m` : ''}`}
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
