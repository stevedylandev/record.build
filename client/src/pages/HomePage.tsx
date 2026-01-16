import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { getLexicon } from "shared";
import { LoginForm } from "@/components/auth/LoginForm";
import { LexiconCombobox } from "@/components/lexicons/LexiconCombobox";
import { RecordForm } from "@/components/forms/RecordForm";

export function HomePage() {
	const { authenticated, loading } = useAuth();
	const [selectedLexiconId, setSelectedLexiconId] = useState<string>("");

	if (loading) {
		return (
			<div className="flex items-center justify-center min-h-[50vh]">
				<p className="text-muted-foreground">Loading...</p>
			</div>
		);
	}

	if (!authenticated) {
		return (
			<div className="flex flex-col items-center justify-center min-h-[60vh] gap-8">
				<div className="text-center space-y-2">
					<h1 className="text-4xl font-bold">record.build</h1>
					<p className="text-muted-foreground">
						Create ATProto records with ease
					</p>
				</div>
				<LoginForm />
			</div>
		);
	}

	const selectedSchema = selectedLexiconId
		? getLexicon(selectedLexiconId)
		: null;

	return (
		<div className="max-w-2xl mx-auto py-8 space-y-6">
			<div className="space-y-2 text-center">
				<h1 className="text-4xl font-bold">record.build</h1>
				<p className="text-muted-foreground">
					Create ATProto records with ease
				</p>
			</div>

			<LexiconCombobox
				value={selectedLexiconId}
				onValueChange={setSelectedLexiconId}
			/>

			{selectedSchema && (
				<RecordForm
					schema={selectedSchema}
					onCreateAnother={() => setSelectedLexiconId("")}
				/>
			)}
		</div>
	);
}
