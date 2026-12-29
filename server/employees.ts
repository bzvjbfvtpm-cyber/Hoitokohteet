export type EmployeeSeed = {
  id: string;
  name: string;
  firstName: string;
  grantAccess: boolean;
};

/** Public copy seeds no employees. Bootstrap or the admin panel adds them at runtime. */
export const EMPLOYEE_SEED: EmployeeSeed[] = [];

export const INITIAL_ACCESS_IDS = EMPLOYEE_SEED.filter((employee) => employee.grantAccess).map((employee) => employee.id);
