import type { FC } from "react";

import useCopyValue from "./copy-value.hook";
import LandingIcon from "./landing-icon";

interface DemoCredentialProperties {
  label: string;
  value: string;
  patientName: string;
  testIdentifier: string;
}

const DemoCredential: FC<DemoCredentialProperties> = ({
  label,
  patientName,
  testIdentifier,
  value,
}) => {
  const { copyStatus, copyValue } = useCopyValue(value);
  const isCopied = copyStatus === "copied";
  return (
    <div className="cred">
      <dt>{label}</dt>
      <dd>
        <code data-testid={testIdentifier}>{value}</code>
        <button
          type="button"
          className="copy"
          onClick={() => void copyValue()}
          aria-label={`Copy ${patientName}'s ${label.toLowerCase()}`}
          data-testid={`${testIdentifier}-copy`}
        >
          <LandingIcon name={isCopied ? "check" : "file"} size={15} />
          <span aria-hidden="true">{isCopied ? "Copied" : "Copy"}</span>
        </button>
        <span className="visually-hidden" role="status">
          {isCopied ? "Copied" : ""}
        </span>
        {copyStatus === "failed" && (
          <span
            className="cred-error"
            role="alert"
            data-testid={`${testIdentifier}-copy-error`}
          >
            Could not copy. Select the text to copy it.
          </span>
        )}
      </dd>
    </div>
  );
};

export default DemoCredential;
