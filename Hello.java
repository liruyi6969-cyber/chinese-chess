import java.util.Scanner;
import java.util.Random;
public class Hello {
        public static void main(String[] args) {
            han();
        }
        public static void han(){
 Scanner sc=new Scanner(System.in);
    System.out.printf("请输入范围\n");
    int a=sc.nextInt();
    int b=sc.nextInt();
    if(a>b){
       System.out.println("比大小不会？操你妈");
       sc.close();
       System.exit(0);
    }
    Random random=new Random();
    int x=random.nextInt(a,b);
    while(true){
    System.out.printf("请输入你要猜的数字\n");
    int c=sc.nextInt();
    if(c>b|c<a){
        System.out.printf("你输入的数字不在该范围内\n");
         continue;
    }
    if(c<x){
        System.out.printf("小了\n");
    }
    if(c>x){
        System.out.printf("大了\n");
    }
    if(c==x){
        
        System.out.printf("Yes\n");    
        break;
    
    }
    }
    
        }
    }
