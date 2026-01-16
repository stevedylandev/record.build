import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { lexicons } from "shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@/components/ui/command";
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@/components/ui/popover";

interface LexiconComboboxProps {
	value: string;
	onValueChange: (value: string) => void;
}

export function LexiconCombobox({
	value,
	onValueChange,
}: LexiconComboboxProps) {
	const [open, setOpen] = useState(false);

	const lexiconList = Object.values(lexicons);
	const selectedLexicon = value ? lexicons[value] : null;

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger asChild>
				<Button
					variant="outline"
					role="combobox"
					aria-expanded={open}
					className="w-full justify-between"
				>
					{selectedLexicon ? selectedLexicon.name : "Select a record type..."}
					<ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent className="sm:w-2xl w-full p-0">
				<Command>
					<CommandInput placeholder="Search record types..." />
					<CommandList>
						<CommandEmpty>No record type found.</CommandEmpty>
						<CommandGroup>
							{lexiconList.map((lexicon) => (
								<CommandItem
									key={lexicon.id}
									value={lexicon.id}
									onSelect={(currentValue) => {
										onValueChange(currentValue === value ? "" : currentValue);
										setOpen(false);
									}}
								>
									<Check
										className={cn(
											"mr-2 h-4 w-4",
											value === lexicon.id ? "opacity-100" : "opacity-0",
										)}
									/>
									<div className="flex flex-col">
										<span>{lexicon.name}</span>
										<span className="text-xs text-muted-foreground">
											{lexicon.id}
										</span>
									</div>
								</CommandItem>
							))}
						</CommandGroup>
					</CommandList>
				</Command>
			</PopoverContent>
		</Popover>
	);
}
