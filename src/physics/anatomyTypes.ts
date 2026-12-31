export interface SubAssembly {
  name: string;
  material: string;
  function: string;
  stateHere: string;
}

export interface ComponentSpec {
  label: string;
  value: string;
}

export interface FailureMode {
  mode: string;
  symptom: string;
}

export interface ComponentAnatomy {
  category: string;
  operatingEnvelope: string;
  materials: string;
  subAssemblies: SubAssembly[];
  specs: ComponentSpec[];
  failureModes: FailureMode[];
}
