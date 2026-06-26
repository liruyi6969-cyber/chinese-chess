import java.util.ArrayList;
import java.util.Scanner;
public class guanli {
    public static void main(String[] args) {
        ArrayList<xinxi>list= new ArrayList<>();
       Scanner sc=new Scanner(System.in);
       loop: while (true) {
       System.out.println("--------------学生管理系统---------------");
       System.out.println("1.添加");
       System.out.println("2.删除");
       System.out.println("3.修改");
       System.out.println("4.查询");
       System.out.println("5.退出");
       System.out.println("请输入您的选择：");
       String choose=sc.next();
       switch (choose) {
        case"1":
            add(list);
            break;
        case"2":
            delet(list);
             break;
        case"3" :
            update(list);  
            break;
        case"4":
            query(list); 
            break;
        case"5":{
            System.out.println("退出");
            break loop;
        }
        default:
            System.out.println("没有这个选项");
            break;
     
       }
    
    }
}

public static void add(ArrayList<xinxi>list){
   xinxi s=null;
    System.out.println("添加");
    Scanner sc=new Scanner(System.in);
     System.out.println("请添加信息");
    while (true) {
       
    System.out.println("id");
    String id=sc.next(); 
    boolean flage=weiyi(list, id);
    if(flage){
        System.out.println("该id已存在,请重新输入");
    }
    else{
        s=new xinxi();
        s.setId(id);
        break ;
    }
}

    
    System.out.println("姓名");
    String name=sc.next();
    s.setName(name);
    System.out.println("年龄");
    int age=sc.nextInt();
    s.setAge(age);
    System.out.println("地址");
    String address=sc.next();
    s.setAddress(address);
    list.add(s);

}
public static void delet(ArrayList<xinxi>list){
   System.out.println("删除");
   Scanner sc=new Scanner(System.in);
    boolean found=false;
    System.out.println("请输入你要删除的学号");
    String shan=sc.next();
    for(xinxi stu:list){
     if(stu.getId(). equals(shan)){
        list.remove(stu);
        found=true;
        System.out.println("删除成功");
        break;
       
     }
     
    }
 if(!found){
        System.out.println("您所要删除的学生不存在");
     }
   }

public static void update(ArrayList<xinxi>list){
   
    Scanner sc=new Scanner(System.in);
    System.out.println("请输入要修改信息的id");
    String id=sc.next();
    xinxi stu=null;
    for(xinxi s:list){
        if(s.getId().equals(id)){
            stu=s;
            break;
        }
    }
    if(stu==null){
       System.out.println("没有该学号，无法修改");
    }
    loo: while(true){ System.out.println("请选择要修改的部分");
        System.out.println("1:id");
        System.out.println("2.名字");
         System.out.println("3.年龄");
          System.out.println("4.地址");
         System.out.println("5.退出");
           String xiugai=sc.next();
        switch (xiugai){
            case "1":
                System.out.println("请输入新的id");
                String newid=sc.next();
                stu.setId(newid);
                break;
        case "2":
                System.out.println("请输入新的名字");
                String newname=sc.next();
                stu.setName(newname);
                break;
        case "3":
                  System.out.println("请输入新的年龄");
                  int newage=sc.nextInt();
                  stu.setAge(newage);
                break;
        case"4":
                  System.out.println("请输入新的家庭地址");
                  String newaddress=sc.next();
                  stu.setAddress(newaddress);
                break;
       case"5":
                break loo;
            default:
                System.out.println("输入有误");
                break;
        }
}
}
public static void query(ArrayList<xinxi>list){
    Scanner sc=new Scanner(System.in);
    System.out.println("查询");
    boolean found=false;
    if(list.size()==0){
        System.out.println("暂无信息");
        return;
    }
    
    if(list.size()>0){
    System.out.println("请输入要查询的学号");
    String xuehao=sc.next();
        for(xinxi stu:list){
        if(stu.getId().equals(xuehao)){
            System.out.println("学号："+stu.getId());
            System.out.println("姓名："+stu.getName());
            System.out.println("年龄："+stu.getAge());
            System.out.println("地址："+stu.getAddress());
             found=true;
             break;
        }
      
    }
    }
     if(!found){
        System.out.println("未查询到信息");
    }
    }

public static boolean weiyi(ArrayList<xinxi>list,String id){
    for(int i=0;i<list.size();i++){
      xinxi s=list.get(i);
      String sid=s.getId();
      if(sid.equals(id)){
         return true;
      }
    }
    return false;
}
}

