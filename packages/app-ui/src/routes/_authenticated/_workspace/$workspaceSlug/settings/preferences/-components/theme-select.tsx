import { Icons } from "@recount/ui/icons";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectItemText,
  SelectValue,
  SelectItemIndicator,
} from "@recount/ui/select";

const ITEMS = [
  {
    Icon: Icons.Sun,
    label: "Light",
    value: "light",
  },
  { Icon: Icons.Moon, label: "Dark", value: "dark" },
  {
    Icon: Icons.Computer,
    label: "System",
    value: "system",
  },
];

export function ThemeSelect() {
  return (
    <Select defaultValue="light">
      <SelectTrigger aria-label="Theme">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ITEMS.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <item.Icon />
            <SelectItemText>{item.label}</SelectItemText>
            <SelectItemIndicator />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
