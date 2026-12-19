
const mosyDbConfig = {
  local: {
    DB_HOST: 'localhost',
    DB_USER: 'root',
    DB_PASS: '',
    DB_NAME: 'devops',
    dateStrings: true
  },
  
  production: {
    DB_HOST: '127.0.0.1',
    DB_USER: 'root',
    DB_PASS: 'StrongPasswordHere',
    DB_NAME: 'devops',
    dateStrings: true

  }
};

//
//
export default mosyDbConfig; 