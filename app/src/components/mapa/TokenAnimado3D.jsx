import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { AdditiveBlending, CatmullRomCurve3, DoubleSide, TubeGeometry, Vector3 } from 'three';
import { montarTrajeto, posicaoNoTrajeto, pulinhoNoTrajeto, progressoNoTrajeto, flutuacao, faseDoNome } from '../../core/movimento3D';
import { trajetoDoArremesso } from '../../core/arremesso3D';
import { foiArraste } from '../../core/camera3D';
import {
    LARGURA_PLACA, ALTURA_PLACA, ALTURA_BASE, RAIO_BASE, COR_SEM_TINGIR,
    letraDoToken, imagemDoToken, anguloParaCamera, alturaDoRotulo,
} from '../../core/standee3D';
import { useTexturasDoStandee } from './texturaStandee';

const PASSO_MAXIMO = 0.1; // segundos: se a aba ficou parada, a animação não dá um salto gigante ao voltar
const COR_SOMBRA = '#000000';
const SEGMENTOS_DO_RASTRO = 64;
const LADOS_DO_RASTRO = 6;
const SUMIR_RASTRO = 0.8; // segundos para o rastro do arremesso sumir depois que ele para
const INCLINACAO_NO_ARREMESSO = 1.1; // radianos: a placa tomba no meio do voo e se endireita ao parar

// 🏃🪧 Um personagem no 3D: um standee (placa em pé com a imagem da ficha, sobre uma base na cor do jogador) que vira
// de frente para a câmera. Sem imagem, ou se ela não carregar, a placa mostra a inicial; vulto é uma placa cinza com "?".
// A posição das regras (casa e altitude) chega pelas props; quando ela muda, o token não
// teletransporta: anda até lá contornando obstáculos, ou voa num arco por cima deles (core/movimento3D.js). Parado no ar,
// flutua de leve, com uma sombra no chão e uma linha mostrando a altura.
// 💥 `arremesso` (o efeito do arremesso deste token, ou null): em vez de andar, sai voando em linha reta até onde parou,
// tombando e deixando um rastro (core/arremesso3D.js). `registro` (ref com um Map): onde ele está desenhado a cada quadro,
// para a câmera seguir. `escondido`: em primeira pessoa o próprio standee some (a câmera está nos olhos dele).
export default function TokenAnimado3D({ tk, altitude, alturas, mapSize, aoClicar, arremesso = null, registro = null, escondido = false }) {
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
    const efeito = useRef(arremesso);
    efeito.current = arremesso;
    const idArremesso = arremesso?.id || '';
    const ultimaPosicao = useRef('');
    const [rastro, setRastro] = useState(null); // geometria do rastro do arremesso (some sozinho)
    const malhaRastro = useRef(null);
    const fimDoRastro = useRef(null);

    // Mudou a posição nas regras: monta o caminho a partir de onde ele está desenhado (mesmo no meio de outro caminho).
    // Se é um arremesso, o caminho é o voo reto; o efeito pode chegar antes ou depois da posição (cada um vem por um lado).
    useEffect(() => {
        const chave = `${tk.x},${tk.y},${altitude}`;
        const mesmaPosicao = chave === ultimaPosicao.current;
        ultimaPosicao.current = chave;
        if (mesmaPosicao && !idArremesso) return; // só o arremesso terminou: nada a refazer
        const [cx, ca, cz] = atual.current;
        const voo = idArremesso ? trajetoDoArremesso(atual.current, { x: tk.x, y: tk.y, alt: altitude }, efeito.current?.impacto) : null;
        if (mesmaPosicao && idArremesso && !voo) return;
        const novo = voo || montarTrajeto({ x: cx - 0.5, y: cz - 0.5, alt: ca }, { x: tk.x, y: tk.y, alt: altitude }, relevo.current);
        if (voo) {
            fimDoRastro.current = null;
            const tubo = new TubeGeometry(new CatmullRomCurve3(voo.pontos.map(p => new Vector3(p[0], p[1] + ALTURA_PLACA / 2, p[2]))), SEGMENTOS_DO_RASTRO, 0.05, LADOS_DO_RASTRO, false);
            tubo.setDrawRange(0, 0); // vai aparecendo junto com o voo (no useFrame)
            setRastro(tubo);
        }
        if (novo) {
            trajeto.current = novo;
            inicio.current = relogio.current;
        } else {
            trajeto.current = null;
            atual.current = [tk.x + 0.5, altitude, tk.y + 0.5];
            paradoDesde.current = relogio.current; // apareceu direto: a flutuação recomeça suave, sem tranco
        }
    }, [tk.x, tk.y, altitude, idArremesso]);

    // O rastro é descartado quando é trocado por outro ou some.
    useEffect(() => () => rastro?.dispose?.(), [rastro]);
    // Sai da lista de posições da câmera ao desmontar.
    useEffect(() => () => registro?.current?.delete?.(tk.nome), [registro, tk.nome]);

    // Posição inicial (antes do primeiro quadro), sem passar `position` pelas props: senão cada mudança daria um salto.
    useLayoutEffect(() => {
        const g = grupo.current;
        if (g?.position?.set) g.position.set(atual.current[0], atual.current[1], atual.current[2]);
    }, []);

    useFrame((estado, delta) => {
        relogio.current += Math.min(delta, PASSO_MAXIMO);
        const caminho = trajeto.current;
        let pulinho = 0;
        let tombo = 0;
        if (caminho) {
            const t = (relogio.current - inicio.current) / caminho.duracao;
            atual.current = posicaoNoTrajeto(caminho, t);
            pulinho = pulinhoNoTrajeto(caminho, t);
            if (caminho.arremesso) {
                tombo = Math.sin(Math.min(1, Math.max(0, t)) * Math.PI) * INCLINACAO_NO_ARREMESSO;
                const malha = malhaRastro.current;
                const total = malha?.geometry?.index?.count;
                if (total) malha.geometry.setDrawRange(0, Math.floor((progressoNoTrajeto(caminho, t) * total) / 6) * 6);
            }
            if (t >= 1) {
                if (caminho.arremesso) fimDoRastro.current = relogio.current;
                trajeto.current = null;
                paradoDesde.current = relogio.current;
            }
        }
        // O rastro do arremesso some aos poucos depois que ele para.
        if (malhaRastro.current && fimDoRastro.current !== null) {
            const passou = (relogio.current - fimDoRastro.current) / SUMIR_RASTRO;
            malhaRastro.current.material.opacity = Math.max(0, 0.7 * (1 - passou));
            malhaRastro.current.visible = passou < 1;
        }
        const [x, alt, z] = atual.current;
        const altura = alt + pulinho + (trajeto.current ? 0 : flutuacao(alt, relogio.current - paradoDesde.current, fase));
        if (grupo.current) grupo.current.position.set(x, altura, z); // o grupo fica nos pés do standee
        // Reaproveita o mesmo vetor a cada quadro (sem criar lixo para o coletor).
        const mapa = registro?.current;
        if (mapa?.get) {
            const salvo = mapa.get(tk.nome);
            if (salvo) { salvo[0] = x; salvo[1] = altura; salvo[2] = z; } else mapa.set(tk.nome, [x, altura, z]);
        }
        const cam = estado?.camera?.position;
        if (placa.current && cam) {
            placa.current.rotation.y = anguloParaCamera(x, z, cam.x, cam.z);
            placa.current.rotation.z = tombo;
        }
        if (sombra.current) {
            sombra.current.visible = !escondido && altura > 0.05;
            sombra.current.position.set(x, 0.03, z);
            const encolhe = 1 / (1 + altura * 0.12); // quanto mais alto, menor e mais fraca a sombra
            sombra.current.scale.set(encolhe, encolhe, encolhe);
        }
        if (linha.current) {
            linha.current.visible = !escondido && altura > 0.3;
            linha.current.position.set(x, altura / 2, z);
            linha.current.scale.set(1, Math.max(0.001, altura), 1);
        }
    });

    const clicar = useCallback((e) => {
        if (!aoClicar) return;
        e.stopPropagation();
        if (foiArraste(e?.delta)) return; // arrastou para girar a câmera: não foi um clique no personagem
        aoClicar(tk.nome);
    }, [aoClicar, tk.nome]);
    // Escondido (primeira pessoa) não recebe cliques: sem a função, o three nem testa o raio contra ele.
    const aoClicarNele = escondido ? undefined : clicar;

    return (
        <>
            <group ref={grupo} visible={!escondido}>
                {/* Base redonda na cor do jogador, com o retrato em cima (vista de cima, parece o token do 2D). */}
                <mesh castShadow receiveShadow position={[0, ALTURA_BASE / 2, 0]} onClick={aoClicarNele}>
                    <cylinderGeometry args={[RAIO_BASE, RAIO_BASE * 1.08, ALTURA_BASE, 32]} />
                    <meshStandardMaterial color={tk.cor} emissive={tk.cor} emissiveIntensity={0.25} roughness={0.5} metalness={0.2} />
                </mesh>
                {/* A placa (e o retrato da base, para não ficar de cabeça para baixo): giram só em pé para ficar de frente para a câmera (no useFrame). */}
                <group ref={placa}>
                    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, ALTURA_BASE + 0.003, 0]}>
                        <circleGeometry args={[RAIO_BASE * 0.86, 32]} />
                        <meshBasicMaterial key={texturas?.retrato?.uuid || 'sem-retrato'} map={texturas?.retrato || null} color={texturas ? COR_SEM_TINGIR : tk.cor} toneMapped={false} />
                    </mesh>
                    <mesh castShadow position={[0, ALTURA_BASE + ALTURA_PLACA / 2, 0]} onClick={aoClicarNele}>
                        <planeGeometry args={[LARGURA_PLACA, ALTURA_PLACA]} />
                        <meshBasicMaterial key={texturas?.placa?.uuid || 'sem-placa'} map={texturas?.placa || null} color={texturas ? COR_SEM_TINGIR : tk.cor} alphaTest={0.5} side={DoubleSide} toneMapped={false} />
                    </mesh>
                </group>
                {/* O nome fica preso pela borda de baixo no topo da placa (com a câmera inclinada, centrado ele tampava a imagem). */}
                {!escondido && (
                    <Html position={[0, alturaDoRotulo(), 0]} style={{ pointerEvents: 'none' }}>
                        <div className="token3d-rotulo" style={{ borderColor: tk.cor }}>
                            {tk.vulto ? '?' : `${tk.nome}${tk.z > 0 ? ` ☁️ ${tk.z}m` : ''}`}
                        </div>
                    </Html>
                )}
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
            {/* 💥 Rastro do arremesso: vai aparecendo junto com o voo e some depois. */}
            {/* key: cada arremesso monta uma malha nova (material visível e opaco de novo; o anterior sumiu aos poucos). */}
            {rastro && (
                <mesh key={rastro.uuid} ref={malhaRastro} geometry={rastro}>
                    <meshBasicMaterial color={tk.cor} transparent opacity={0.7} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
                </mesh>
            )}
        </>
    );
}
