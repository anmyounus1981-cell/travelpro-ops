type ContactFields = {
  clientType: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
};

type TravelFields = {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate: string;
};

type CheckedField =
  | "corporateClient" | "contactName" | "contactEmail" | "contactPhone"
  | keyof TravelFields | "passengerCount";

export type InquiryFieldIssue = { field: CheckedField; message: string };

export function contactIssue(fields: ContactFields): InquiryFieldIssue | undefined {
  const { clientType, companyName, contactName, contactEmail, contactPhone } = fields;
  if (!contactName) return { field: "contactName", message: "Enter your name or contact person name." };
  if (clientType === "corporate" && !companyName) {
    return { field: "corporateClient", message: "Enter the company name." };
  }
  if (!contactEmail && !contactPhone) {
    return { field: "contactEmail", message: "Enter an email address or phone number." };
  }
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    return { field: "contactEmail", message: "Enter a valid email address." };
  }
  if (contactPhone && !/^\+[1-9][0-9]{7,14}$/.test(contactPhone)) {
    return { field: "contactPhone", message: "Include the phone country code, for example +8801700000000." };
  }
}

export function travelIssue(fields: TravelFields): InquiryFieldIssue | undefined {
  for (const field of ["origin", "destination"] as const) {
    if (fields[field] && !/^[A-Z]{3}$/.test(fields[field].toUpperCase())) {
      const label = field === "origin" ? "Origin" : "Destination";
      return { field, message: `${label} must be a three-letter airport code.` };
    }
  }

  for (const field of ["departureDate", "returnDate"] as const) {
    const value = fields[field];
    if (!value) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return { field, message: "Travel dates must use YYYY-MM-DD." };
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      return { field, message: "Enter a valid travel date." };
    }
  }

  if (fields.returnDate && !fields.departureDate) {
    return { field: "departureDate", message: "Enter a departure date before a return date." };
  }
  if (fields.returnDate && fields.returnDate < fields.departureDate) {
    return { field: "returnDate", message: "Return date cannot precede departure." };
  }
}

export function passengerCountIssue(value: string): InquiryFieldIssue | undefined {
  if (value && !/^[1-9]\d{0,2}$/.test(value)) {
    return { field: "passengerCount", message: "Passenger count must be an integer from 1 to 999." };
  }
}
