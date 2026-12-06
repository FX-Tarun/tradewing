
"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";

export default function StartupAnimation({
  onComplete,
}: {
  onComplete?: () => void;
}) {
  const [visible, setVisible] = useState(true);
  const [logoReady, setLogoReady] = useState(false);

  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const atmosphereRef = useRef<HTMLDivElement | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const logoImageRef = useRef<HTMLImageElement | null>(null);
  const logoGlowRef = useRef<HTMLDivElement | null>(null);
  const sweepRef = useRef<HTMLDivElement | null>(null);
  const sweepBandRef = useRef<HTMLDivElement | null>(null);
  const marketTextRef = useRef<HTMLDivElement | null>(null);
  const brandTextRef = useRef<HTMLDivElement | null>(null);
  const accentRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Wait for the actual logo asset before starting the animation.
    if (!visible || !logoReady || !stageRef.current) return;

    const ctx = gsap.context(() => {
      const stage = stageRef.current;
      const atmosphere = atmosphereRef.current;
      const hud = hudRef.current;
      const logoImage = logoImageRef.current;
      const logoGlow = logoGlowRef.current;
      const sweep = sweepRef.current;
      const sweepBand = sweepBandRef.current;

      if (
        !stage ||
        !atmosphere ||
        !hud ||
        !logoImage ||
        !logoGlow
      ) {
        return;
      }

      const rings = gsap.utils.toArray<HTMLElement>(
        ".hud-ring",
        hud
      );

      const arcs = gsap.utils.toArray<HTMLElement>(
        ".hud-arc",
        hud
      );

      const particles = gsap.utils.toArray<HTMLElement>(
        ".hud-particle",
        hud
      );

      const ticks = hud.querySelector(".hud-ticks");
      const core = hud.querySelector(".hud-core");

      gsap.set(stage, { opacity: 1 });

      gsap.set(atmosphere, {
        opacity: 0,
        scale: 0.65,
      });

      gsap.set(hud, { opacity: 1 });

      gsap.set(rings, {
        opacity: 0,
        scale: 0.65,
        rotation: -35,
      });

      gsap.set(arcs, {
        opacity: 0,
        rotation: -90,
      });

      gsap.set(ticks, {
        opacity: 0,
        rotation: -20,
      });

      // Keep particles centred while revealing their positions.
      gsap.set(particles, {
        opacity: 0,
        scale: 0,
        xPercent: -50,
        yPercent: -50,
      });

      gsap.set(core, {
        opacity: 0,
        scale: 0.5,
      });

      /*
       * LOGO INITIAL STATE
       *
       * The main logo remains sharp.
       * The separate glow layer is clipped to the upper symbol area,
       * excluding the lettering underneath the symbol.
       */
      gsap.set(logoImage, {
        opacity: 0,
        scale: 0.975,
        transformOrigin: "50% 50%",
      });

      gsap.set(logoGlow, {
        opacity: 0,
        scale: 0.985,
        transformOrigin: "50% 50%",
      });

      if (sweep && sweepBand) {
        gsap.set(sweep, { opacity: 1 });

        gsap.set(sweepBand, {
          xPercent: -180,
          opacity: 0,
        });
      }

      gsap.set(
        [
          marketTextRef.current,
          brandTextRef.current,
          accentRef.current,
        ],
        {
          opacity: 0,
          y: 12,
        }
      );

      const timeline = gsap.timeline({
        defaults: {
          ease: "power3.out",
        },
        onComplete: () => {
          setVisible(false);
          onCompleteRef.current?.();
        },
      });

      // Atmospheric background.
      timeline.to(
        atmosphere,
        {
          opacity: 1,
          scale: 1,
          duration: 1.15,
          ease: "power2.out",
        },
        0
      );

      // Central energy core.
      timeline.to(
        core,
        {
          opacity: 0.8,
          scale: 1,
          duration: 1.1,
          ease: "power2.out",
        },
        0.25
      );

      // Concentric HUD rings.
      timeline.to(
        rings,
        {
          opacity: (index) =>
            [0.42, 0.52, 0.34, 0.42][index % 4],
          scale: 1,
          rotation: 0,
          duration: 1.1,
          stagger: 0.1,
          ease: "power3.out",
        },
        0.25
      );

      // Segmented rotating arcs.
      timeline.to(
        arcs,
        {
          opacity: (index) =>
            index % 2 === 0 ? 0.7 : 0.42,
          rotation: (index) =>
            index % 2 === 0 ? 95 : -105,
          duration: 1.2,
          stagger: 0.08,
          ease: "power2.out",
        },
        0.65
      );

      // Fine radial markings.
      timeline.to(
        ticks,
        {
          opacity: 0.6,
          rotation: 0,
          duration: 1,
        },
        0.75
      );

      // Symmetrical particle reveal.
      timeline.to(
        particles,
        {
          opacity: 0.8,
          scale: 1,
          duration: 0.55,
          stagger: {
            each: 0.075,
            from: "center",
          },
          ease: "back.out(1.8)",
        },
        1
      );

      /*
       * VECTOR SYMBOL REVEAL
       *
       * A short, restrained blue flare appears behind the symbol.
       * It expands slightly and fades completely.
       * It does not remain glowing after the reveal.
       */

      timeline.to(
        logoGlow,
        {
          opacity: 0.48,
          scale: 1.025,
          duration: 0.38,
          ease: "power2.out",
        },
        0.98
      );

      timeline.to(
        logoImage,
        {
          opacity: 1,
          scale: 1,
          duration: 0.88,
          ease: "power3.out",
        },
        1.08
      );

      // Fade the symbol glow completely away.
      timeline.to(
        logoGlow,
        {
          opacity: 0,
          scale: 1.075,
          duration: 0.72,
          ease: "power2.in",
        },
        1.48
      );

      /*
       * SHOOTING-STAR LIGHT SWEEP
       *
       * The sweep travels across the symbol only.
       * Its mask and clipping prevent it from illuminating the lettering.
       */
      if (sweep && sweepBand) {
        timeline.to(
          sweepBand,
          {
            xPercent: 520,
            opacity: 0.72,
            duration: 0.72,
            ease: "power2.inOut",
          },
          1.15
        );

        timeline.to(
          sweepBand,
          {
            opacity: 0,
            duration: 0.2,
            ease: "power2.out",
          },
          1.72
        );
      }

      // MARKET IGNITION text — unchanged.
      timeline.to(
        marketTextRef.current,
        {
          opacity: 1,
          y: 0,
          duration: 0.48,
          ease: "power3.out",
        },
        2.05
      );

      // TRADEWING wordmark — unchanged.
      timeline.to(
        brandTextRef.current,
        {
          opacity: 1,
          y: 0,
          duration: 0.5,
          ease: "power3.out",
        },
        2.35
      );

      timeline.to(
        accentRef.current,
        {
          opacity: 1,
          y: 0,
          duration: 0.45,
          ease: "power2.out",
        },
        2.55
      );

      // Continuous HUD movement.
      if (rings[0]) {
        gsap.to(rings[0], {
          rotation: 360,
          duration: 24,
          repeat: -1,
          ease: "none",
        });
      }

      if (rings[1]) {
        gsap.to(rings[1], {
          rotation: -360,
          duration: 32,
          repeat: -1,
          ease: "none",
        });
      }

      if (arcs[0]) {
        gsap.to(arcs[0], {
          rotation: "+=360",
          duration: 12,
          repeat: -1,
          ease: "none",
        });
      }

      if (arcs[1]) {
        gsap.to(arcs[1], {
          rotation: "-=360",
          duration: 18,
          repeat: -1,
          ease: "none",
        });
      }

      gsap.to(core, {
        opacity: 0.55,
        scale: 1.08,
        duration: 2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      gsap.to(atmosphere, {
        scale: 1.07,
        opacity: 0.85,
        duration: 3,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      // Smooth transition to the existing dashboard hand-off.
      timeline.to(
        stage,
        {
          opacity: 0,
          duration: 0.58,
          ease: "power2.inOut",
        },
        3.35
      );
    }, stageRef);

    return () => {
      ctx.revert();
    };
  }, [visible, logoReady]);

  if (!visible) return null;

  return (
    <div
      ref={stageRef}
      className="startup-stage"
      aria-hidden="true"
    >
      <div className="startup-content">
        {/* Atmospheric background */}
        <div
          ref={atmosphereRef}
          className="startup-atmosphere"
        />

        {/* Futuristic HUD system */}
        <div
          ref={hudRef}
          className="startup-hud"
        >
          <div className="hud-core" />

          <div className="hud-ring hud-ring-outer" />
          <div className="hud-ring hud-ring-middle" />
          <div className="hud-ring hud-ring-inner" />
          <div className="hud-ring hud-ring-fine" />

          <div className="hud-ticks" />

          <div className="hud-arc hud-arc-one" />
          <div className="hud-arc hud-arc-two" />
          <div className="hud-arc hud-arc-three" />

          {/* Eight equally spaced particles */}
          <div
            className="hud-particle"
            style={{ left: "50%", top: "4%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "82.5%", top: "17.5%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "96%", top: "50%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "82.5%", top: "82.5%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "50%", top: "96%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "17.5%", top: "82.5%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "4%", top: "50%" }}
          />

          <div
            className="hud-particle"
            style={{ left: "17.5%", top: "17.5%" }}
          />

          <div className="hud-scan-line" />
        </div>

        {/* Original Vector logo */}
        <div className="startup-logo-wrap">
          <div
            className="startup-logo"
            style={{
              opacity: 1,
              filter: "none",
            }}
          >
            {/*
              Isolated glow layer.

              The lower 32% is clipped so the glow affects
              the Vector symbol, not the lettering underneath.
            */}
            <div
              ref={logoGlowRef}
              className="startup-logo-glow"
              style={{
                position: "absolute",
                inset: 0,
                zIndex: 0,
                opacity: 0,
                pointerEvents: "none",
                mixBlendMode: "screen",
                transformOrigin: "50% 50%",
                clipPath: "inset(0 0 32% 0)",
                overflow: "hidden",
              }}
            >
              <Image
                src="/vector-logo.png"
                alt=""
                aria-hidden="true"
                width={1536}
                height={1024}
                quality={100}
                priority
                sizes="(max-width: 640px) 84vw, 520px"
                className="startup-logo-image"
                style={{
                  display: "block",
                  width: "100%",
                  height: "auto",
                  filter:
                    "blur(10px) saturate(1.15) brightness(1.08) drop-shadow(0 0 12px rgba(21,159,255,0.42))",
                  userSelect: "none",
                }}
              />
            </div>

            {/* Sharp foreground logo */}
            <Image
              ref={logoImageRef}
              src="/vector-logo.png"
              alt="TradeWing Logo"
              width={1536}
              height={1024}
              quality={100}
              priority
              sizes="(max-width: 640px) 84vw, 520px"
              className="startup-logo-image"
              onLoad={() => setLogoReady(true)}
              onError={() => setLogoReady(true)}
              style={{
                position: "relative",
                zIndex: 1,
                opacity: 0,
                willChange: "transform, opacity",
              }}
            />

            {/*
              Shooting-star sweep.

              The same clipping keeps the light sweep
              restricted to the Vector symbol.
            */}
            <div
              ref={sweepRef}
              className="startup-logo-sweep"
              style={{
                zIndex: 2,
                clipPath: "inset(0 0 32% 0)",
              }}
            >
              <div
                ref={sweepBandRef}
                className="startup-logo-sweep-band"
              />
            </div>
          </div>
        </div>

        {/* Intro typography */}
        <div className="startup-text">
          <div
            ref={marketTextRef}
            className="startup-text-market"
          >
            MARKET IGNITION
          </div>

          <div
            ref={brandTextRef}
            className="startup-text-brand"
          >
            TRADE<span className="startup-wordmark-accent">WING</span>
          </div>

          <div
            ref={accentRef}
            className="startup-text-accent"
          />
        </div>
      </div>
    </div>
  );
}
