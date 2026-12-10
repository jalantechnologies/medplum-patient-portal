import { configuration } from "../configuration";
import routes from "../constants/routes";
import {
  ApplicationError,
  ApplicationLayout,
  Appointments,
  BookAppointment,
  CarePlans,
  HealthProfile,
  HealthRecords,
  Home,
  Medications,
  NotFound,
  PageError,
  PeopleAndAccess,
  RecordChoiceOutlet,
  SignIn,
  SignUp,
  TestResults,
} from "../pages";
import {
  AllergyIntoleranceProvider,
  AppointmentListProvider,
  AppointmentProvider,
  BookingProvider,
  CarePlanListProvider,
  CarePlanProvider,
  CareTeamProvider,
  ConditionProvider,
  DiagnosticReportProvider,
  FamilyCareProvider,
  GoalProvider,
  ImmunizationProvider,
  MedicationRequestProvider,
  ObservationProvider,
  PatientProvider,
  ProcedureProvider,
  RecordSourceProvider,
  ServiceRequestProvider,
} from "../providers";
import { ProtectedRoute } from "./guards/protected-route";
import { PublicRoute } from "./guards/public-route";

export const routeObjects = [
  {
    errorElement: <ApplicationError />,
    children: [
      {
        element: <PublicRoute />,
        children: [
          { path: routes.SIGN_IN, element: <SignIn /> },
          ...(configuration.isSignUpEnabled
            ? [{ path: routes.SIGN_UP, element: <SignUp /> }]
            : []),
        ],
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            element: (
              <PatientProvider>
                <FamilyCareProvider>
                  <ApplicationLayout>
                    <CarePlanProvider>
                      <AppointmentProvider>
                        <RecordSourceProvider>
                          <RecordChoiceOutlet />
                        </RecordSourceProvider>
                      </AppointmentProvider>
                    </CarePlanProvider>
                  </ApplicationLayout>
                </FamilyCareProvider>
              </PatientProvider>
            ),
            children: [
              {
                errorElement: <PageError />,
                children: [
                  { path: routes.HOME, element: <Home /> },
                  {
                    path: routes.HEALTH_PROFILE,
                    element: (
                      <MedicationRequestProvider key={routes.HEALTH_PROFILE}>
                        <AllergyIntoleranceProvider>
                          <HealthProfile />
                        </AllergyIntoleranceProvider>
                      </MedicationRequestProvider>
                    ),
                  },
                  {
                    path: routes.MEDICATIONS,
                    element: (
                      <MedicationRequestProvider key={routes.MEDICATIONS}>
                        <Medications />
                      </MedicationRequestProvider>
                    ),
                  },
                  {
                    path: routes.TEST_RESULTS,
                    element: (
                      <DiagnosticReportProvider>
                        <TestResults />
                      </DiagnosticReportProvider>
                    ),
                  },
                  {
                    path: routes.HEALTH_RECORDS,
                    element: (
                      <ConditionProvider>
                        <AllergyIntoleranceProvider>
                          <ProcedureProvider>
                            <ImmunizationProvider>
                              <ObservationProvider>
                                <HealthRecords />
                              </ObservationProvider>
                            </ImmunizationProvider>
                          </ProcedureProvider>
                        </AllergyIntoleranceProvider>
                      </ConditionProvider>
                    ),
                  },
                  {
                    path: routes.APPOINTMENTS,
                    element: (
                      <AppointmentListProvider>
                        <Appointments />
                      </AppointmentListProvider>
                    ),
                  },
                  {
                    path: routes.BOOK_APPOINTMENT,
                    element: (
                      <BookingProvider>
                        <BookAppointment />
                      </BookingProvider>
                    ),
                  },
                  {
                    path: routes.CARE_PLANS,
                    element: (
                      <CarePlanListProvider>
                        <GoalProvider>
                          <ServiceRequestProvider>
                            <CareTeamProvider>
                              <CarePlans />
                            </CareTeamProvider>
                          </ServiceRequestProvider>
                        </GoalProvider>
                      </CarePlanListProvider>
                    ),
                  },
                  {
                    path: routes.PEOPLE_AND_ACCESS,
                    element: <PeopleAndAccess />,
                  },
                  { path: "*", element: <NotFound /> },
                ],
              },
            ],
          },
        ],
      },
    ],
  },
];
