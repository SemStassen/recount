import { Button } from "@recount/ui/button";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@recount/ui/menu";
import { StatusDot } from "@recount/ui/status-dot";

export function AnimationSpeedMenu({
  speed,
  onSpeedChange,
}: {
  readonly speed: number;
  readonly onSpeedChange: (speed: number) => void;
}) {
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
            onSpeedChange(value);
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
