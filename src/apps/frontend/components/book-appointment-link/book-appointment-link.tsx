import { Button, SIZE } from "baseui/button";
import type { FC } from "react";

import routes from "../../constants/routes";
import RouterLink from "../router-link/router-link";

const BookAppointmentLink: FC = () => (
  <Button
    href={routes.BOOK_APPOINTMENT}
    size={SIZE.compact}
    overrides={{ BaseButton: { props: { $as: RouterLink } } }}
    data-testid="book-appointment-link"
  >
    Book appointment
  </Button>
);

export default BookAppointmentLink;
