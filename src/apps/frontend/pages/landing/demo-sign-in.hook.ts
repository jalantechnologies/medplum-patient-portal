import { useState } from "react";

import { useAuthenticationContext } from "../../contexts";
import type {
  AsynchronousOperationError,
  DemoPatient,
  Nullable,
} from "../../types";

const useDemoSignIn = () => {
  const { isSignInLoading, signIn } = useAuthenticationContext();
  const [signInError, setSignInError] = useState<Nullable<string>>(null);

  const signInAsDemoPatient = async ({ email, password }: DemoPatient) => {
    if (isSignInLoading) {
      return;
    }
    setSignInError(null);
    try {
      await signIn(email, password);
    } catch (error) {
      setSignInError((error as AsynchronousOperationError).message);
    }
  };

  return { isSignInLoading, signInAsDemoPatient, signInError };
};

export default useDemoSignIn;
