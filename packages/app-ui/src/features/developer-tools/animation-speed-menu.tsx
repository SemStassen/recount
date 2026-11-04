import { Button } from "@recount/ui/button";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@recount/ui/menu";
import { StatusDot } from "@recount/ui/status-dot";
import { useEffect, useState } from "react";

export function AnimationSpeedMenu() {
  const [speed, setSpeed] = useState(1);

  useEffect(() => {
    if (speed === 1) {
      return;
    }

    // `motion` drives its JavaScript animations from performance.now, so a
    // slower clock slows every one of them, whatever its transition.
    const realNow = performance.now.bind(performance);
    const slowedFrom = realNow();
    performance.now = () => slowedFrom + (realNow() - slowedFrom) * speed;

    // CSS transitions and animations are Web Animations, and so are the ones
    // that `motion` gives to the browser. Each frame finds the ones that just started.
    let frame = requestAnimationFrame(function applySpeed() {
      for (const animation of document.getAnimations()) {
        animation.playbackRate = speed;
      }

      frame = requestAnimationFrame(applySpeed);
    });

    // oxlint-disable-next-line typescript/consistent-return -- Normal speed sets nothing up, so it has nothing to clean up.
    return () => {
      cancelAnimationFrame(frame);
      Reflect.deleteProperty(performance, "now");

      for (const animation of document.getAnimations()) {
        animation.playbackRate = 1;
      }
    };
  }, [speed]);

  return (
    <Menu>
      <MenuTrigger
        render={({ children, ...props }) => (
          <Button variant="ghost" size="sm" {...props}>
            <StatusDot state={speed === 1 ? "success" : "warning"} />
            Animations: {speed}×{children}
          </Button>
        )}
      />
      <MenuContent side="top">
        <MenuRadioGroup
          value={speed}
          onValueChange={(value: number) => {
            setSpeed(value);
          }}
        >
          {[1, 0.5, 0.25, 0.1].map((option) => (
            <MenuRadioItem key={option} value={option}>
              {option}×
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
