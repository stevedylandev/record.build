import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import type { LexiconSchema, FormField as FormFieldType, BlobRef } from "shared";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import { FormField } from "./FormField";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8787";

interface UploadBlobResponse {
	success?: boolean;
	blob?: BlobRef;
	error?: string;
}

interface RecordFormProps {
	schema: LexiconSchema;
	onCreateAnother?: () => void;
}

interface FormState {
	[key: string]: unknown;
}

interface CreateResponse {
	success?: boolean;
	uri?: string;
	cid?: string;
	error?: string;
}

export function RecordForm({ schema, onCreateAnother }: RecordFormProps) {
	const navigate = useNavigate();
	const [formData, setFormData] = useState<FormState>({});
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [result, setResult] = useState<{ uri: string; cid: string } | null>(
		null,
	);
	const [submitError, setSubmitError] = useState<string | null>(null);

	// Initialize form with default values
	useEffect(() => {
		const initialData: FormState = {};
		for (const [key, field] of Object.entries(schema.fields)) {
			if (field.type === "datetime" && (field as { auto?: boolean }).auto) {
				initialData[key] = new Date().toISOString();
			} else if (field.type === "array") {
				initialData[key] = [];
			} else if (field.default !== undefined) {
				initialData[key] = field.default;
			}
		}
		setFormData(initialData);
	}, [schema]);

	const handleFieldChange = (name: string, value: unknown) => {
		setFormData((prev) => ({ ...prev, [name]: value }));
		// Clear error when user changes the field
		if (errors[name]) {
			setErrors((prev) => {
				const next = { ...prev };
				delete next[name];
				return next;
			});
		}
	};

	const validateForm = (): boolean => {
		const newErrors: Record<string, string> = {};

		for (const [key, field] of Object.entries(schema.fields)) {
			const value = formData[key];

			// Check required fields
			if (field.required) {
				if (value === undefined || value === null || value === "") {
					newErrors[key] = "This field is required";
					continue;
				}
				if (Array.isArray(value) && value.length === 0) {
					// Arrays are okay to be empty unless explicitly required
				}
			}

			// Type-specific validation
			if (value && field.type === "string") {
				const stringField = field as FormFieldType & { maxLength?: number };
				if (
					stringField.maxLength &&
					(value as string).length > stringField.maxLength
				) {
					newErrors[key] = `Maximum ${stringField.maxLength} characters`;
				}
			}

			if (value && field.type === "textarea") {
				const textField = field as FormFieldType & { maxLength?: number };
				if (
					textField.maxLength &&
					(value as string).length > textField.maxLength
				) {
					newErrors[key] = `Maximum ${textField.maxLength} characters`;
				}
			}

			if (value && field.type === "uri") {
				try {
					new URL(value as string);
				} catch {
					newErrors[key] = "Invalid URL format";
				}
			}
		}

		setErrors(newErrors);
		return Object.keys(newErrors).length === 0;
	};

	const uploadBlob = async (file: File): Promise<BlobRef> => {
		const response = await fetch(`${API_URL}/records/upload-blob`, {
			method: "POST",
			credentials: "include",
			headers: {
				"Content-Type": file.type,
			},
			body: file,
		});

		const data: UploadBlobResponse = await response.json();

		if (!response.ok || !data.blob) {
			throw new Error(data.error || "Failed to upload blob");
		}

		return data.blob;
	};

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setSubmitError(null);
		setResult(null);

		if (!validateForm()) {
			return;
		}

		setIsSubmitting(true);

		try {
			// Process form data and upload blobs
			const processedData: FormState = { ...formData };

			for (const [key, field] of Object.entries(schema.fields)) {
				if (field.type === "blob" && formData[key] instanceof File) {
					const blobRef = await uploadBlob(formData[key] as File);
					processedData[key] = blobRef;
				}
			}

			const response = await fetch(`${API_URL}/records/create`, {
				method: "POST",
				credentials: "include",
				headers: {
					"Content-Type": "application/json",
				},
				body: JSON.stringify({
					collection: schema.id,
					record: processedData,
				}),
			});

			const data: CreateResponse = await response.json();

			if (!response.ok) {
				throw new Error(data.error || "Failed to create record");
			}

			if (data.uri && data.cid) {
				setResult({ uri: data.uri, cid: data.cid });
			}
		} catch (error) {
			setSubmitError(
				error instanceof Error ? error.message : "Failed to create record",
			);
		} finally {
			setIsSubmitting(false);
		}
	};

	if (result) {
		return (
			<Card className="w-full max-w-2xl">
				<CardHeader>
					<CardTitle className="text-green-600">Record Created</CardTitle>
					<CardDescription>
						Your {schema.name} was created successfully
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<div className="space-y-2">
						<p className="text-sm font-medium">URI</p>
						<code className="block p-2 bg-muted rounded text-xs break-all">
							<a href={`https://pdsls.dev/${result.uri}`} target="_blank">
								{result.uri}
							</a>
						</code>
					</div>
					<div className="space-y-2">
						<p className="text-sm font-medium">CID</p>
						<code className="block p-2 bg-muted rounded text-xs break-all">
							{result.cid}
						</code>
					</div>
					<div className="flex gap-2">
						<Button onClick={() => {
							if (onCreateAnother) {
								onCreateAnother();
							} else {
								navigate("/create");
							}
						}}>Create Another</Button>
						<Button
							variant="outline"
							onClick={() => {
								setResult(null);
								setFormData({});
							}}
						>
							Create Same Type
						</Button>
					</div>
				</CardContent>
			</Card>
		);
	}

	return (
		<Card className="w-full max-w-2xl">
			<CardHeader>
				<CardTitle>{schema.name}</CardTitle>
				<CardDescription>{schema.description}</CardDescription>
				<code className="text-xs text-muted-foreground">{schema.id}</code>
			</CardHeader>
			<CardContent>
				<form onSubmit={handleSubmit} className="space-y-6">
					{schema.fieldOrder.map((fieldName) => {
						const field = schema.fields[fieldName];
						if (!field) return null;

						return (
							<FormField
								key={fieldName}
								name={fieldName}
								field={field}
								value={formData[fieldName]}
								onChange={(value) => handleFieldChange(fieldName, value)}
								error={errors[fieldName]}
							/>
						);
					})}

					{submitError && (
						<div className="p-3 bg-destructive/10 border border-destructive/20 rounded text-sm text-destructive">
							{submitError}
						</div>
					)}

					<div className="flex gap-2">
						<Button type="submit" disabled={isSubmitting}>
							{isSubmitting ? "Creating..." : "Create Record"}
						</Button>
						<Button
							type="button"
							variant="outline"
							onClick={() => navigate("/create")}
						>
							Cancel
						</Button>
					</div>
				</form>
			</CardContent>
		</Card>
	);
}
